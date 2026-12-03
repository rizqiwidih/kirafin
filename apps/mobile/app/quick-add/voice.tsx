import { formatMoney, matchAutoCategoryRule } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useAutoRulesQuery,
  useInvalidateWorkspace,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { useVoiceCapture } from '../../src/hooks/useVoiceCapture';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

export default function QuickAddVoiceScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const userId = useSessionStore((s) => s.user.id);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const rulesQuery = useAutoRulesQuery(activeWorkspaceId);
  const wallets = walletsQuery.data ?? [];
  const rules = rulesQuery.data ?? [];

  const localeTag = locale === 'en' ? 'en-US' : 'id-ID';
  const {
    isListening,
    transcript,
    parsedDraft,
    errorMessage,
    startListening,
    stopListening,
    updateManualTranscript,
  } = useVoiceCapture(localeTag);

  const [selectedWalletId, setSelectedWalletId] = useState<string>('');
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!parsedDraft?.walletHint || wallets.length === 0) {
      if (!selectedWalletId && wallets[0]) {
        setSelectedWalletId(wallets[0].id);
      }
      return;
    }
    const hint = parsedDraft.walletHint.toLowerCase();
    const matched = wallets.find(
      (w) =>
        w.name.toLowerCase().includes(hint) ||
        (w.institutionCode?.toLowerCase().includes(hint) ?? false),
    );
    if (matched) {
      setSelectedWalletId(matched.id);
    } else if (!selectedWalletId && wallets[0]) {
      setSelectedWalletId(wallets[0].id);
    }
  }, [parsedDraft?.walletHint, selectedWalletId, wallets]);

  async function handleConfirmSave() {
    setSaveError(null);
    if (!activeWorkspaceId || !parsedDraft) {
      setSaveError(
        'Speak or type an expense with an amount first (for example: makan siang 45rb).',
      );
      return;
    }
    const targetWallet = selectedWalletId || wallets[0]?.id;
    if (!targetWallet) {
      setSaveError('Create a wallet first before logging transactions.');
      return;
    }

    const catMatch = matchAutoCategoryRule(parsedDraft.note, rules);
    mobileRepository.recordTransactionWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId: targetWallet,
      categoryId: catMatch?.categoryId ?? null,
      type: parsedDraft.txType,
      amountMinor: parsedDraft.amountMinor,
      merchantName: parsedDraft.note,
      note: `Voice: ${parsedDraft.rawTranscript}`,
      source: 'voice_local',
      createdBy: userId,
    });
    await invalidate(activeWorkspaceId);
    router.back();
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.container}
    >
      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.title, { color: tokens.textPrimary }]}>
          Local Speech-to-Text Capture
        </Text>
        <Text style={[styles.helper, { color: tokens.textSecondary }]}>
          Examples: "makan siang 45rb", "beli kopi 28k pakai GoPay", "gaji 8,5jt masuk Mandiri",
          "lunch 12.50 cash".
        </Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (isListening) {
              stopListening();
            } else {
              void startListening();
            }
          }}
          style={[
            styles.micButton,
            { backgroundColor: isListening ? tokens.expense : tokens.accent },
          ]}
        >
          <Text style={[styles.micButtonText, { color: tokens.onAccent }]}>
            {isListening ? 'Stop Listening' : 'Tap to Speak'}
          </Text>
        </Pressable>

        {errorMessage ? (
          <Text style={[styles.helper, { color: tokens.expense }]}>{errorMessage}</Text>
        ) : null}

        <TextInput
          value={transcript}
          onChangeText={updateManualTranscript}
          placeholder="Transcript or type manually..."
          placeholderTextColor={tokens.textMuted}
          multiline
          style={[
            styles.transcriptInput,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.borderControl,
              color: tokens.textPrimary,
            },
          ]}
        />
      </View>

      {parsedDraft ? (
        <View
          style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.accent }]}
        >
          <Text style={[styles.title, { color: tokens.textPrimary }]}>Draft Preview</Text>
          <Text style={[styles.amountText, { color: tokens.accent }]}>
            {formatMoney(parsedDraft.amountMinor, parsedDraft.currencyCode)}
          </Text>
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            Type: {parsedDraft.txType} | Note: {parsedDraft.note}
            {parsedDraft.walletHint ? ` | Wallet hint: ${parsedDraft.walletHint}` : ''}
          </Text>

          {wallets.length > 0 ? (
            <View style={styles.walletRow}>
              {wallets.map((w) => {
                const active = w.id === selectedWalletId;
                return (
                  <Pressable
                    key={w.id}
                    accessibilityRole="button"
                    onPress={() => setSelectedWalletId(w.id)}
                    style={[
                      styles.walletChip,
                      {
                        backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                        borderColor: active ? tokens.accent : tokens.borderControl,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.walletChipText,
                        { color: active ? tokens.onAccent : tokens.textPrimary },
                      ]}
                    >
                      {w.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {saveError ? (
            <Text style={[styles.helper, { color: tokens.expense }]}>{saveError}</Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => void handleConfirmSave()}
            style={[styles.saveButton, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.micButtonText, { color: tokens.onAccent }]}>Confirm & Save</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.md,
    gap: spacing.md,
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  helper: {
    fontSize: 13,
    lineHeight: 19,
  },
  micButton: {
    minHeight: 52,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  transcriptInput: {
    minHeight: 84,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 12,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  amountText: {
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  walletRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  walletChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  walletChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  saveButton: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
});
