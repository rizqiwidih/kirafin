import { formatMoney, matchAutoCategoryRule, parseLocalReceiptOrTransferText } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useAutoRulesQuery,
  useInvalidateWorkspace,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { useLocalOcr } from '../../src/hooks/useLocalOcr';
import { useSessionStore } from '../../src/stores';

export default function QuickAddScanScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const searchParams = useLocalSearchParams<{
    sharedUri?: string;
    sharedMimeType?: string;
    sharedText?: string;
  }>();

  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const userId = useSessionStore((s) => s.user.id);
  const invalidate = useInvalidateWorkspace();

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const rulesQuery = useAutoRulesQuery(activeWorkspaceId);
  const wallets = walletsQuery.data ?? [];
  const rules = rulesQuery.data ?? [];

  const { isScanning, errorMessage, recognizeUri, pickFromGallery, captureFromCamera } =
    useLocalOcr();

  const [rawText, setRawText] = useState('');
  const [sourceOrigin, setSourceOrigin] = useState<'local_ocr' | 'share_intent'>('local_ocr');
  const [selectedWalletId, setSelectedWalletId] = useState<string>('');
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedWalletId && wallets[0]) {
      setSelectedWalletId(wallets[0].id);
    }
  }, [selectedWalletId, wallets]);

  useEffect(() => {
    const sharedText = typeof searchParams.sharedText === 'string' ? searchParams.sharedText : '';
    const sharedUri = typeof searchParams.sharedUri === 'string' ? searchParams.sharedUri : '';
    const mime = typeof searchParams.sharedMimeType === 'string' ? searchParams.sharedMimeType : '';

    if (sharedText) {
      setSourceOrigin('share_intent');
      setRawText(sharedText);
      return;
    }

    if (sharedUri) {
      setSourceOrigin('share_intent');
      if (mime === 'application/pdf') {
        setRawText(
          `Shared PDF Proof: ${sharedUri.split('/').pop() ?? 'statement.pdf'}\nTotal Transaksi : Rp `,
        );
      } else {
        void recognizeUri(sharedUri).then((outcome) => {
          if (outcome.rawText) {
            setRawText(outcome.rawText);
          }
        });
      }
    }
  }, [recognizeUri, searchParams.sharedMimeType, searchParams.sharedText, searchParams.sharedUri]);

  const parsedDraft = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseLocalReceiptOrTransferText(rawText);
  }, [rawText]);

  const existingDuplicate = useMemo(() => {
    if (!activeWorkspaceId || !parsedDraft?.dedupeHash) return null;
    return (
      mobileRepository.findTransactionByDedupeHash(activeWorkspaceId, parsedDraft.dedupeHash) ??
      null
    );
  }, [activeWorkspaceId, parsedDraft?.dedupeHash]);

  async function handleSaveDraft() {
    setSaveError(null);
    if (!activeWorkspaceId || !parsedDraft) {
      setSaveError('Scan an image or paste receipt text with a valid total first.');
      return;
    }
    const targetWallet = selectedWalletId || wallets[0]?.id;
    if (!targetWallet) {
      setSaveError('Create a wallet first before saving.');
      return;
    }

    const catMatch = matchAutoCategoryRule(parsedDraft.merchantName ?? rawText, rules);
    mobileRepository.recordTransactionWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId: targetWallet,
      categoryId: catMatch?.categoryId ?? null,
      type: parsedDraft.txType,
      amountMinor: parsedDraft.totalMinor,
      feeMinor: parsedDraft.adminFeeMinor,
      merchantName: parsedDraft.merchantName ?? 'Scanned Receipt',
      note: parsedDraft.referenceCode ? `Ref ${parsedDraft.referenceCode}` : 'Scanned receipt',
      source: sourceOrigin === 'share_intent' ? 'share_intent' : 'receipt_ocr',
      dedupeHash: parsedDraft.dedupeHash,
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
          Local ML Kit OCR & Transfer Proof
        </Text>
        <Text style={[styles.helper, { color: tokens.textSecondary }]}>
          Source: {sourceOrigin === 'share_intent' ? 'Android Share Intent' : 'Local ML Kit OCR'}
        </Text>

        <View style={styles.btnRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              void captureFromCamera().then((res) => {
                if (res?.rawText) setRawText(res.rawText);
              })
            }
            style={[styles.actionBtn, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>
              {isScanning ? 'Scanning...' : 'Take Photo'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              void pickFromGallery().then((res) => {
                if (res?.rawText) setRawText(res.rawText);
              })
            }
            style={[
              styles.actionBtn,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.borderControl,
                borderWidth: 1,
              },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Pick Gallery</Text>
          </Pressable>
        </View>

        {errorMessage ? (
          <Text style={[styles.helper, { color: tokens.expense }]}>{errorMessage}</Text>
        ) : null}

        <TextInput
          value={rawText}
          onChangeText={setRawText}
          multiline
          placeholder="OCR text appears here (or paste receipt/transfer text to test)..."
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.textArea,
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
          <Text style={[styles.title, { color: tokens.textPrimary }]}>
            {parsedDraft.kind === 'transfer_proof' ? 'Transfer Proof Draft' : 'Receipt Draft'}
          </Text>
          <Text style={[styles.amountText, { color: tokens.accent }]}>
            {formatMoney(parsedDraft.totalMinor, parsedDraft.currencyCode)}
          </Text>
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            Merchant/Recipient: {parsedDraft.merchantName ?? 'Unknown'} | Fee:{' '}
            {formatMoney(parsedDraft.adminFeeMinor, parsedDraft.currencyCode)}
          </Text>

          {existingDuplicate ? (
            <View
              style={[
                styles.dupBanner,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.warning },
              ]}
            >
              <Text style={[styles.helper, { color: tokens.warning }]}>
                Duplicate receipt/proof detected in this workspace (
                {existingDuplicate.occurredAt.slice(0, 10)}).
              </Text>
            </View>
          ) : null}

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
                        styles.btnText,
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
            onPress={() => void handleSaveDraft()}
            style={[styles.saveBtn, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>Confirm & Save</Text>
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
  btnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  textArea: {
    minHeight: 112,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 12,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  amountText: {
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dupBanner: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 10,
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
  saveBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
});
