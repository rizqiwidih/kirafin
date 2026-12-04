import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import {
  buildEmoneySyncPreview,
  classifyNfcError,
  DEFAULT_BALANCE_MASK,
  type DecodedEmoneyScanResult,
  decodeIndonesianEmoneyScan,
  type EmoneyNfcErrorCode,
  type EmoneySyncPreview,
  formatDateTimeLabel,
  formatMoney,
  getEmoneyIssuerLabel,
  getUiCopy,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertCircle, CheckCircle2, CreditCard, RotateCw, Settings } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  cancelEmoneyScan,
  isNativeNfcModuleLinked,
  isNfcEnabled,
  isNfcSupported,
  openNfcSettings,
  scanSingleEmoneyCard,
} from '../../modules/kirafin-nfc-emoney/src';
import { NfcTapIllustration } from '../../src/components/KirafinIllustrations';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useInvalidateWorkspace,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, usePrivacyStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';
import { canUseLedger } from '../../src/workspace/permissions';

export default function ScanEmoneyScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const { walletId: paramWalletId } = useLocalSearchParams<{ walletId?: string }>();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const copy = getUiCopy(locale);

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const txQuery = useTransactionsQuery(activeWorkspaceId);
  const wallets = walletsQuery.data ?? [];
  const transactions = txQuery.data ?? [];

  const [nfcLinked] = useState(() => isNativeNfcModuleLinked());
  const [nfcSupported, setNfcSupported] = useState<boolean | null>(null);
  const [nfcEnabled, setNfcEnabled] = useState<boolean | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [decodedScan, setDecodedScan] = useState<DecodedEmoneyScanResult | null>(null);
  const [syncPreview, setSyncPreview] = useState<EmoneySyncPreview | null>(null);
  const [matchedWalletId, setMatchedWalletId] = useState<string | null>(paramWalletId ?? null);
  const [manualBalanceText, setManualBalanceText] = useState('');
  const [errorCode, setErrorCode] = useState<EmoneyNfcErrorCode | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const canManage = canUseLedger(activeRole);
  const canRecord = canUseLedger(activeRole);
  const paramWallet = wallets.find((w) => w.id === paramWalletId) ?? null;

  useEffect(() => {
    let mounted = true;
    async function checkNfc() {
      const supported = await isNfcSupported();
      const enabled = supported ? await isNfcEnabled() : false;
      if (!mounted) return;
      setNfcSupported(supported);
      setNfcEnabled(enabled);
    }
    void checkNfc();
    return () => {
      mounted = false;
      void cancelEmoneyScan();
    };
  }, []);

  function closeSheet() {
    void cancelEmoneyScan();
    router.back();
  }

  function mapErrorCopy(code: EmoneyNfcErrorCode): string {
    switch (code) {
      case 'ERR_NFC_DISABLED':
        return copy.nfc.nfcDisabledDesc;
      case 'ERR_NFC_UNSUPPORTED':
        return copy.nfc.nfcUnsupportedDesc;
      case 'ERR_TAG_LOST':
        return copy.nfc.tagLostError;
      case 'ERR_FLAZZ_GEN1_ENCRYPTED':
        return copy.nfc.flazzGen1EncryptedError;
      case 'ERR_UNSUPPORTED_CARD':
        return copy.nfc.unsupportedCardError;
      default:
        return copy.nfc.genericReadError;
    }
  }

  async function handleStartScan() {
    void triggerHaptic('light');
    setErrorCode(null);
    setStatusMessage(null);
    setDecodedScan(null);
    setSyncPreview(null);

    const enabled = await isNfcEnabled();
    setNfcEnabled(enabled);
    if (!enabled) {
      setErrorCode('ERR_NFC_DISABLED');
      setStatusMessage(copy.nfc.nfcDisabledDesc);
      void triggerHaptic('warning');
      return;
    }

    setIsScanning(true);
    try {
      const raw = await scanSingleEmoneyCard();
      const decoded = decodeIndonesianEmoneyScan(raw);
      setDecodedScan(decoded);

      const matched =
        wallets.find(
          (w) =>
            w.type === 'e_money' &&
            (w.cardUidHash === decoded.cardUidHash || w.id === paramWalletId),
        ) ?? null;

      setMatchedWalletId(matched?.id ?? null);

      const dedupeSet = new Set(
        transactions.map((t) => t.dedupeHash).filter((h): h is string => Boolean(h)),
      );
      const preview = buildEmoneySyncPreview({
        scan: decoded,
        previousBalanceMinor: matched ? matched.cachedBalanceMinor : decoded.balanceMinor,
        existingDedupeHashes: dedupeSet,
      });
      setSyncPreview(preview);
      void triggerHaptic('success');
    } catch (err) {
      const code = classifyNfcError(err);
      setErrorCode(code);
      setStatusMessage(mapErrorCopy(code));
      void triggerHaptic('error');
    } finally {
      setIsScanning(false);
    }
  }

  async function handleSaveAndSync() {
    if (!activeWorkspaceId || !decodedScan || !syncPreview || !canRecord) return;
    void triggerHaptic('medium');
    const nowIso = decodedScan.scannedAtIso;

    if (!matchedWalletId) {
      if (!canManage) {
        setStatusMessage(
          locale === 'id'
            ? 'Hanya Admin atau Co-Admin yang dapat mendaftarkan kartu e-money baru.'
            : 'Only Admins or Co-Admins can register a new e-money card.',
        );
        return;
      }
      const historyItems = syncPreview.transactionsToRecord.filter(
        (item) => item.type !== 'adjustment',
      );
      const netSignedHistory = historyItems.reduce(
        (sum, item) => sum + (item.type === 'income' ? item.amountMinor : -item.amountMinor),
        0,
      );
      const initialOpeningMinor = decodedScan.balanceMinor - netSignedHistory;
      const createdWallet = mobileRepository.createWallet({
        workspaceId: activeWorkspaceId,
        name: `${getEmoneyIssuerLabel(decodedScan.issuer)}${decodedScan.cardLast4 ? ` ••${decodedScan.cardLast4}` : ''}`,
        type: 'e_money',
        openingBalanceMinor: initialOpeningMinor,
        currencyCode: 'IDR',
        colorToken: decodedScan.issuer === 'bca_flazz' ? 'cobalt' : 'amber',
        iconKey: 'card',
        emoneyIssuer: decodedScan.issuer,
        cardUidHash: decodedScan.cardUidHash,
        cardLast4: decodedScan.cardLast4,
        lastNfcSyncedAt: nowIso,
      });
      for (const item of historyItems) {
        if (item.type === 'adjustment') continue;
        mobileRepository.recordTransactionWithOutbox({
          workspaceId: activeWorkspaceId,
          walletId: createdWallet.id,
          type: item.type,
          amountMinor: item.amountMinor,
          occurredAt: item.occurredAtIso,
          merchantName: item.merchantName,
          note: item.note,
          source: 'nfc_emoney',
          dedupeHash: item.dedupeHash,
          createdBy: userId,
        });
      }
      await invalidate(activeWorkspaceId);
      closeSheet();
      return;
    }

    for (const item of syncPreview.transactionsToRecord) {
      if (item.type === 'adjustment') continue;
      mobileRepository.recordTransactionWithOutbox({
        workspaceId: activeWorkspaceId,
        walletId: matchedWalletId,
        type: item.type,
        amountMinor: item.amountMinor,
        occurredAt: item.occurredAtIso,
        merchantName: item.merchantName,
        note: item.note,
        source: 'nfc_emoney',
        dedupeHash: item.dedupeHash,
        createdBy: userId,
      });
    }

    if (canManage) {
      mobileRepository.updateWalletWithOutbox({
        workspaceId: activeWorkspaceId,
        walletId: matchedWalletId,
        cardUidHash: decodedScan.cardUidHash,
        cardLast4: decodedScan.cardLast4,
        emoneyIssuer: decodedScan.issuer,
        lastNfcSyncedAt: nowIso,
      });
    }

    await invalidate(activeWorkspaceId);
    closeSheet();
  }

  async function handleManualFallbackSave() {
    if (!activeWorkspaceId || !canManage) return;
    const targetMinor = Number.parseInt(manualBalanceText.replace(/[^0-9-]/g, ''), 10);
    if (Number.isNaN(targetMinor) || targetMinor < 0) {
      setStatusMessage('Masukkan nominal saldo Rupiah yang valid.');
      return;
    }
    void triggerHaptic('success');
    if (paramWallet) {
      mobileRepository.reconcileWalletBalanceWithOutbox({
        workspaceId: activeWorkspaceId,
        walletId: paramWallet.id,
        actualPhysicalBalanceMinor: targetMinor,
        createdBy: userId,
      });
    } else {
      mobileRepository.createWallet({
        workspaceId: activeWorkspaceId,
        name: 'BCA Flazz Gen 1',
        type: 'e_money',
        openingBalanceMinor: targetMinor,
        currencyCode: 'IDR',
        colorToken: 'cobalt',
        iconKey: 'card',
        emoneyIssuer: 'bca_flazz',
      });
    }
    await invalidate(activeWorkspaceId);
    closeSheet();
  }

  return (
    <WhiteBottomSheet
      visible
      onClose={closeSheet}
      title={copy.nfc.sheetTitle}
      subtitle={copy.nfc.supportedCards}
      snapPoints={['72%', '92%']}
    >
      <View
        style={[
          styles.guideCard,
          { backgroundColor: tokens.sheetSurface, borderRadius: radii.md, padding: spacing.md },
        ]}
      >
        <NfcTapIllustration active={isScanning} />
        <Text style={[styles.guideText, { color: tokens.sheetTextPrimary }]}>
          {isScanning ? copy.nfc.readingCard : copy.nfc.readyInstruction}
        </Text>
        {isScanning ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={tokens.sheetAccentText} />
            <Text style={[styles.loadingCaption, { color: tokens.sheetTextSecondary }]}>
              {copy.nfc.readingCard}
            </Text>
          </View>
        ) : null}
      </View>

      {statusMessage ? (
        <View
          style={[
            styles.alertBox,
            {
              backgroundColor: '#FEF2F2',
              borderColor: '#FCA5A5',
              borderRadius: radii.md,
            },
          ]}
        >
          <AlertCircle size={18} color="#B91C1C" strokeWidth={2} />
          <View style={styles.alertCopy}>
            <Text style={[styles.alertText, { color: '#991B1B' }]}>{statusMessage}</Text>
          </View>
        </View>
      ) : null}

      {!nfcLinked || nfcSupported === false ? (
        <View
          style={[
            styles.groupCard,
            { backgroundColor: tokens.sheetSurface, borderRadius: radii.md, padding: spacing.md },
          ]}
        >
          <Text style={[styles.cardTitle, { color: tokens.sheetTextPrimary }]}>
            {copy.nfc.nfcUnsupportedTitle}
          </Text>
          <Text style={[styles.cardBody, { color: tokens.sheetTextSecondary }]}>
            {!nfcLinked
              ? 'Pemindaian NFC aktif pada build APK Android resmi.'
              : copy.nfc.nfcUnsupportedDesc}
          </Text>
          {paramWallet && canManage ? (
            <>
              <BottomSheetTextInput
                value={manualBalanceText}
                onChangeText={setManualBalanceText}
                keyboardType="numeric"
                placeholder="Saldo kartu terbaru (IDR)"
                placeholderTextColor="#787E78"
                style={[
                  styles.sheetInput,
                  {
                    backgroundColor: tokens.sheetBg,
                    borderColor: tokens.sheetBorder,
                    color: tokens.sheetTextPrimary,
                    borderRadius: radii.sm,
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleManualFallbackSave()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.full },
                ]}
              >
                <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
                  {copy.common.save}
                </Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : nfcEnabled === false || errorCode === 'ERR_NFC_DISABLED' ? (
        <View
          style={[
            styles.groupCard,
            { backgroundColor: tokens.sheetSurface, borderRadius: radii.md, padding: spacing.md },
          ]}
        >
          <Text style={[styles.cardTitle, { color: tokens.sheetTextPrimary }]}>
            {copy.nfc.nfcDisabledTitle}
          </Text>
          <Text style={[styles.cardBody, { color: tokens.sheetTextSecondary }]}>
            {copy.nfc.nfcDisabledDesc}
          </Text>
          <View style={styles.buttonRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => void openNfcSettings()}
              style={[
                styles.primaryBtn,
                { backgroundColor: tokens.accent, borderRadius: radii.full, flex: 1 },
              ]}
            >
              <Settings size={16} color={tokens.onAccent} strokeWidth={2} />
              <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
                {copy.nfc.openNfcSettings}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleStartScan()}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.sheetBg,
                  borderColor: tokens.sheetBorder,
                  borderRadius: radii.full,
                },
              ]}
            >
              <RotateCw size={15} color={tokens.sheetTextPrimary} strokeWidth={2} />
              <Text style={[styles.secondaryBtnText, { color: tokens.sheetTextPrimary }]}>
                {copy.nfc.retryScan}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : !decodedScan ? (
        <View style={{ gap: spacing.sm }}>
          <Pressable
            accessibilityRole="button"
            disabled={isScanning}
            onPress={() => void handleStartScan()}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: isScanning ? tokens.sheetSurface : tokens.accent,
                borderRadius: radii.full,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <CreditCard
              size={18}
              color={isScanning ? tokens.sheetTextPrimary : tokens.onAccent}
              strokeWidth={2}
            />
            <Text
              style={[
                styles.primaryBtnText,
                { color: isScanning ? tokens.sheetTextPrimary : tokens.onAccent },
              ]}
            >
              {isScanning
                ? copy.nfc.readingCard
                : errorCode
                  ? copy.nfc.retryScan
                  : copy.nfc.startScan}
            </Text>
          </Pressable>

          {errorCode === 'ERR_FLAZZ_GEN1_ENCRYPTED' && canManage ? (
            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: tokens.sheetSurface,
                  borderRadius: radii.md,
                  padding: spacing.md,
                },
              ]}
            >
              <Text style={[styles.cardTitle, { color: tokens.sheetTextPrimary }]}>
                {paramWallet ? 'Perbarui Saldo Flazz Gen 1' : 'Simpan BCA Flazz Gen 1 Manual'}
              </Text>
              <BottomSheetTextInput
                value={manualBalanceText}
                onChangeText={setManualBalanceText}
                keyboardType="numeric"
                placeholder="Masukkan saldo Flazz saat ini (Rp)"
                placeholderTextColor="#787E78"
                style={[
                  styles.sheetInput,
                  {
                    backgroundColor: tokens.sheetBg,
                    borderColor: tokens.sheetBorder,
                    color: tokens.sheetTextPrimary,
                    borderRadius: radii.sm,
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleManualFallbackSave()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.full },
                ]}
              >
                <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
                  {copy.common.save}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {decodedScan && syncPreview ? (
        <View
          style={[
            styles.resultCard,
            {
              backgroundColor: tokens.sheetSurface,
              borderColor: tokens.sheetBorder,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <View style={styles.resultHeader}>
            <View>
              <Text style={[styles.issuerLabel, { color: tokens.sheetTextSecondary }]}>
                {getEmoneyIssuerLabel(decodedScan.issuer)}
                {decodedScan.cardLast4 ? ` · ••${decodedScan.cardLast4}` : ''}
              </Text>
              <Text style={[styles.resultBalance, { color: tokens.sheetTextPrimary }]}>
                {isBalanceVisible
                  ? formatMoney(decodedScan.balanceMinor, 'IDR')
                  : DEFAULT_BALANCE_MASK}
              </Text>
            </View>
            <CheckCircle2 size={24} color="#16A34A" strokeWidth={2.2} />
          </View>

          {!matchedWalletId && decodedScan.historyEntries.length === 0 ? (
            <Text style={[styles.cardBody, { color: tokens.sheetTextSecondary }]}>
              {canManage
                ? locale === 'id'
                  ? 'Kartu baru terdeteksi. Ketuk tombol di bawah untuk menyimpan ke daftar e-money.'
                  : 'New card detected. Tap below to add it to your e-money wallets.'
                : locale === 'id'
                  ? 'Kartu ini belum terdaftar pada akun Anda.'
                  : 'This card is not registered to your workspace yet.'}
            </Text>
          ) : syncPreview.transactionsToRecord.length === 0 ? (
            <Text style={[styles.cardBody, { color: '#15803D' }]}>{copy.nfc.cardUpToDate}</Text>
          ) : (
            <View style={{ gap: 6 }}>
              <Text style={[styles.cardBody, { color: tokens.sheetTextSecondary }]}>
                {syncPreview.usedBalanceDeltaFallback
                  ? locale === 'id'
                    ? 'Selisih saldo terdeteksi:'
                    : 'Balance delta detected:'
                  : locale === 'id'
                    ? `Riwayat chip kartu (${syncPreview.transactionsToRecord.length}):`
                    : `Card chip history (${syncPreview.transactionsToRecord.length}):`}
              </Text>
              {syncPreview.transactionsToRecord.map((row, idx) => {
                const chipEntry = decodedScan.historyEntries[idx];
                return (
                  <View
                    key={row.dedupeHash}
                    style={[styles.previewRow, { borderTopColor: tokens.sheetBorder }]}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={[styles.rowLabel, { color: tokens.sheetTextPrimary }]}>
                        {row.merchantName}
                      </Text>
                      <Text
                        style={{ fontSize: 11, color: tokens.sheetTextSecondary, marginTop: 2 }}
                      >
                        {formatDateTimeLabel(row.occurredAtIso, locale)}
                        {chipEntry?.balanceAfterMinor != null && isBalanceVisible
                          ? ` · ${locale === 'id' ? 'Saldo' : 'Bal'} ${formatMoney(chipEntry.balanceAfterMinor, 'IDR')}`
                          : ''}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.rowLabel,
                        { color: row.type === 'income' ? '#15803D' : '#BE123C' },
                      ]}
                    >
                      {isBalanceVisible
                        ? `${row.type === 'income' ? '+' : '-'}${formatMoney(row.amountMinor, 'IDR')}`
                        : DEFAULT_BALANCE_MASK}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          <View style={styles.actionsStack}>
            {canRecord && (matchedWalletId || canManage) ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleSaveAndSync()}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: tokens.accent,
                    borderRadius: radii.full,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
              >
                <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
                  {matchedWalletId ? copy.nfc.saveAndSync : copy.nfc.addEmoneyCard}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleStartScan()}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.sheetBg,
                  borderColor: tokens.sheetBorder,
                  borderRadius: radii.full,
                },
              ]}
            >
              <RotateCw size={15} color={tokens.sheetTextPrimary} strokeWidth={2} />
              <Text style={[styles.secondaryBtnText, { color: tokens.sheetTextPrimary }]}>
                {copy.nfc.retryScan}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </WhiteBottomSheet>
  );
}

const styles = StyleSheet.create({
  guideCard: {
    alignItems: 'center',
    gap: 10,
  },
  guideText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadingCaption: {
    fontFamily: 'SpaceGrotesk_500Medium',
    fontSize: 12,
  },
  alertBox: {
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  alertCopy: { flex: 1 },
  alertText: {
    fontFamily: 'SpaceGrotesk_500Medium',
    fontSize: 13,
    lineHeight: 19,
  },
  groupCard: {
    gap: 10,
  },
  cardTitle: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 15,
    fontWeight: '700',
  },
  cardBody: {
    fontFamily: 'SpaceGrotesk_400Regular',
    fontSize: 13,
    lineHeight: 19,
  },
  sheetInput: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'SpaceGrotesk_500Medium',
    fontSize: 15,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  primaryBtnText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  secondaryBtnText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 14,
    fontWeight: '600',
  },
  resultCard: {
    borderWidth: 1,
    gap: 12,
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  issuerLabel: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 13,
  },
  resultBalance: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
  },
  rowLabel: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 13,
    fontWeight: '600',
  },
  actionsStack: {
    gap: 8,
    marginTop: 4,
  },
});
