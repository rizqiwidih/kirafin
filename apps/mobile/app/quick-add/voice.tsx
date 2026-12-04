import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { formatMoney, getUiCopy, matchAutoCategoryRule } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { Mic, MicOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useAutoRulesQuery,
  useInvalidateWorkspace,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { useVoiceCapture } from '../../src/hooks/useVoiceCapture';
import { usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

export default function QuickAddVoiceScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const userId = useSessionStore((s) => s.user.id);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const copy = getUiCopy(locale);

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
      void triggerHaptic('warning');
      setSaveError('Ucapkan atau ketik transaksi beserta nominalnya (misal: makan siang 45rb).');
      return;
    }
    const targetWallet = selectedWalletId || wallets[0]?.id;
    if (!targetWallet) {
      setSaveError('Buat dompet terlebih dahulu sebelum menyimpan transaksi.');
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
    void triggerHaptic('success');
    await invalidate(activeWorkspaceId);
    router.back();
  }

  return (
    <WhiteBottomSheet
      visible
      onClose={() => {
        if (isListening) stopListening();
        router.back();
      }}
      title="Catat Lewat Suara"
      subtitle='Contoh: "makan siang 45rb" atau "gaji 8,5jt masuk Mandiri"'
      snapPoints={['76%', '92%']}
    >
      <View style={styles.container}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void triggerHaptic('medium');
            if (isListening) {
              stopListening();
            } else {
              void startListening();
            }
          }}
          style={[
            styles.micButton,
            {
              backgroundColor: isListening ? tokens.expense : tokens.accent,
              borderRadius: radii.full,
            },
          ]}
        >
          {isListening ? (
            <MicOff size={20} color={tokens.onAccent} strokeWidth={2.2} />
          ) : (
            <Mic size={20} color={tokens.onAccent} strokeWidth={2.2} />
          )}
          <Text style={[styles.micText, { color: tokens.onAccent }]}>
            {isListening ? 'Hentikan Rekaman' : 'Ketuk untuk Bicara'}
          </Text>
        </Pressable>

        <BottomSheetTextInput
          value={transcript}
          onChangeText={updateManualTranscript}
          multiline
          placeholder="Hasil ucapan atau ketik manual..."
          placeholderTextColor={tokens.sheetTextSecondary}
          style={[
            styles.input,
            {
              backgroundColor: tokens.sheetSurface,
              borderColor: tokens.sheetBorder,
              color: tokens.sheetTextPrimary,
              borderRadius: radii.md,
            },
          ]}
        />

        {errorMessage ? (
          <Text style={[styles.errorText, { color: tokens.expense }]}>{errorMessage}</Text>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {wallets.map((w) => {
            const active = selectedWalletId === w.id;
            return (
              <Pressable
                key={w.id}
                accessibilityRole="button"
                onPress={() => setSelectedWalletId(w.id)}
                style={[
                  styles.walletChip,
                  {
                    backgroundColor: active ? tokens.accent : tokens.sheetSurface,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? tokens.onAccent : tokens.sheetTextPrimary,
                    fontFamily: 'Sora_600SemiBold',
                    fontSize: 12,
                  }}
                >
                  {w.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {parsedDraft ? (
          <View
            style={[
              styles.previewCard,
              {
                backgroundColor: tokens.sheetSurface,
                borderRadius: radii.card,
                padding: spacing.md,
              },
            ]}
          >
            <Text style={[styles.previewTitle, { color: tokens.sheetTextPrimary }]}>
              {parsedDraft.txType === 'income' ? 'Pemasukan' : 'Pengeluaran'} ·{' '}
              {formatMoney(parsedDraft.amountMinor, 'IDR')}
            </Text>
            <Text style={{ color: tokens.sheetTextSecondary, fontSize: 13 }}>
              Catatan: {parsedDraft.note}
            </Text>
          </View>
        ) : null}

        {saveError ? (
          <Text style={[styles.errorText, { color: tokens.expense }]}>{saveError}</Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => void handleConfirmSave()}
          style={[styles.saveBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
        >
          <Text style={[styles.saveBtnText, { color: tokens.onAccent }]}>{copy.common.save}</Text>
        </Pressable>
      </View>
    </WhiteBottomSheet>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  micButton: {
    minHeight: TOUCH_TARGET_MIN_PX + 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  micText: { fontFamily: 'Sora_700Bold', fontSize: 15, fontWeight: '700' },
  input: {
    minHeight: 84,
    borderWidth: 1,
    padding: 14,
    fontFamily: 'Sora_400Regular',
    fontSize: 14,
    textAlignVertical: 'top',
  },
  walletChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  previewCard: { gap: 4 },
  previewTitle: { fontFamily: 'Sora_700Bold', fontSize: 16, fontWeight: '700' },
  errorText: { fontFamily: 'Sora_600SemiBold', fontSize: 13 },
  saveBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: { fontFamily: 'Sora_700Bold', fontSize: 15, fontWeight: '700' },
});
