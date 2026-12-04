import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import {
  formatMoney,
  getUiCopy,
  matchAutoCategoryRule,
  parseLocalReceiptOrTransferText,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Camera, Image as ImageIcon } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useAutoRulesQuery,
  useInvalidateWorkspace,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { useLocalOcr } from '../../src/hooks/useLocalOcr';
import { usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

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
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const copy = getUiCopy(locale);

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const rulesQuery = useAutoRulesQuery(activeWorkspaceId);
  const wallets = walletsQuery.data ?? [];
  const rules = rulesQuery.data ?? [];

  const { isScanning, errorMessage, recognizeUri, pickFromGallery, captureFromCamera } =
    useLocalOcr();

  const [rawText, setRawText] = useState('');
  const [sourceOrigin, setSourceOrigin] = useState<'local_ocr' | 'share_intent'>('local_ocr');
  const [selectedWalletId, setSelectedWalletId] = useState<string>('');
  const [counterpartyWalletId, setCounterpartyWalletId] = useState<string>('');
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
          `Bukti PDF: ${sharedUri.split('/').pop() ?? 'statement.pdf'}\nTotal Transaksi : Rp `,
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

  useEffect(() => {
    const destination = wallets.find((wallet) => wallet.id !== selectedWalletId);
    if (
      parsedDraft?.txType === 'transfer' &&
      (!counterpartyWalletId || counterpartyWalletId === selectedWalletId)
    ) {
      setCounterpartyWalletId(destination?.id ?? '');
    }
  }, [counterpartyWalletId, parsedDraft?.txType, selectedWalletId, wallets]);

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
      void triggerHaptic('warning');
      setSaveError('Pindai foto struk atau tempel teks transaksi yang valid terlebih dahulu.');
      return;
    }
    const targetWallet = selectedWalletId || wallets[0]?.id;
    if (!targetWallet) {
      setSaveError('Buat dompet terlebih dahulu sebelum menyimpan.');
      return;
    }

    if (parsedDraft.txType === 'transfer' && !counterpartyWalletId) {
      setSaveError(
        locale === 'id' ? 'Pilih dompet tujuan transfer.' : 'Choose a destination wallet.',
      );
      return;
    }

    const catMatch = matchAutoCategoryRule(parsedDraft.merchantName ?? rawText, rules);
    mobileRepository.recordTransactionWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId: targetWallet,
      counterpartyWalletId: parsedDraft.txType === 'transfer' ? counterpartyWalletId : null,
      categoryId: catMatch?.categoryId ?? null,
      type: parsedDraft.txType,
      // Parsed totals already include the admin fee; adding it again double counts.
      amountMinor: parsedDraft.totalMinor,
      feeMinor: 0,
      merchantName: parsedDraft.merchantName ?? 'Struk Belanja',
      note: parsedDraft.referenceCode ? `Ref ${parsedDraft.referenceCode}` : 'Scan struk',
      source: sourceOrigin === 'share_intent' ? 'share_intent' : 'receipt_ocr',
      dedupeHash: parsedDraft.dedupeHash,
      createdBy: userId,
    });
    void triggerHaptic('success');
    await invalidate(activeWorkspaceId);
    router.back();
  }

  return (
    <WhiteBottomSheet
      visible
      onClose={() => router.back()}
      title="Pindai Struk & Bukti Transfer"
      subtitle="Diproses lokal di perangkat Anda tanpa mengunggah foto mentah."
      snapPoints={['82%', '95%']}
    >
      <View style={styles.container}>
        <View style={styles.actionRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void triggerHaptic('light');
              void captureFromCamera().then((res) => {
                if (res?.rawText) setRawText(res.rawText);
              });
            }}
            style={[styles.actionBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
          >
            <Camera size={16} color={tokens.onAccent} strokeWidth={2} />
            <Text style={[styles.actionText, { color: tokens.onAccent }]}>Kamera</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void triggerHaptic('light');
              void pickFromGallery().then((res) => {
                if (res?.rawText) setRawText(res.rawText);
              });
            }}
            style={[
              styles.actionBtn,
              {
                backgroundColor: tokens.sheetSurface,
                borderColor: tokens.sheetBorder,
                borderWidth: 1,
                borderRadius: radii.full,
              },
            ]}
          >
            <ImageIcon size={16} color={tokens.sheetTextPrimary} strokeWidth={2} />
            <Text style={[styles.actionText, { color: tokens.sheetTextPrimary }]}>Galeri</Text>
          </Pressable>
        </View>

        {isScanning ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={tokens.sheetAccentText} />
            <Text style={{ color: tokens.sheetTextSecondary, fontSize: 13 }}>
              Membaca teks struk secara lokal...
            </Text>
          </View>
        ) : null}

        {errorMessage ? (
          <Text style={[styles.errorText, { color: tokens.expense }]}>{errorMessage}</Text>
        ) : null}

        <BottomSheetTextInput
          value={rawText}
          onChangeText={setRawText}
          multiline
          placeholder="Teks hasil OCR atau tempel mutasi bukti transfer di sini..."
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

        {parsedDraft?.txType === 'transfer' ? (
          <>
            <Text style={{ color: tokens.sheetTextSecondary, fontSize: 12, fontWeight: '600' }}>
              {locale === 'id' ? 'Ke dompet tujuan' : 'To destination wallet'}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {wallets
                .filter((wallet) => wallet.id !== selectedWalletId)
                .map((wallet) => {
                  const active = counterpartyWalletId === wallet.id;
                  return (
                    <Pressable
                      key={wallet.id}
                      accessibilityRole="button"
                      onPress={() => setCounterpartyWalletId(wallet.id)}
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
                        {wallet.name}
                      </Text>
                    </Pressable>
                  );
                })}
            </ScrollView>
          </>
        ) : null}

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
              {parsedDraft.merchantName ?? 'Draft Struk'} ·{' '}
              {formatMoney(parsedDraft.totalMinor, 'IDR')}
            </Text>
            {parsedDraft.adminFeeMinor > 0 ? (
              <Text style={{ color: tokens.sheetTextSecondary, fontSize: 12 }}>
                Biaya admin: {formatMoney(parsedDraft.adminFeeMinor, 'IDR')}
              </Text>
            ) : null}
            {existingDuplicate ? (
              <Text style={{ color: tokens.warning, fontSize: 12, fontWeight: '600' }}>
                Peringatan: transaksi serupa sudah tercatat pada{' '}
                {existingDuplicate.occurredAt.slice(0, 10)}.
              </Text>
            ) : null}
          </View>
        ) : null}

        {saveError ? (
          <Text style={[styles.errorText, { color: tokens.expense }]}>{saveError}</Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => void handleSaveDraft()}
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
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionText: { fontFamily: 'Sora_700Bold', fontSize: 14, fontWeight: '700' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    minHeight: 110,
    borderWidth: 1,
    padding: 14,
    fontFamily: 'Sora_400Regular',
    fontSize: 13,
    textAlignVertical: 'top',
  },
  walletChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  previewCard: { gap: 4 },
  previewTitle: { fontFamily: 'Sora_700Bold', fontSize: 15, fontWeight: '700' },
  errorText: { fontFamily: 'Sora_600SemiBold', fontSize: 13 },
  saveBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: { fontFamily: 'Sora_700Bold', fontSize: 15, fontWeight: '700' },
});
