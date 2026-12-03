import {
  buildEmoneySyncPreview,
  DEFAULT_BALANCE_MASK,
  type DecodedEmoneyScanResult,
  decodeIndonesianEmoneyScan,
  type EmoneySyncPreview,
  formatMoney,
  getEmoneyIssuerLabel,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  cancelEmoneyScan,
  isNativeNfcModuleLinked,
  isNfcEnabled,
  isNfcSupported,
  openNfcSettings,
  scanSingleEmoneyCard,
} from '../../modules/kirafin-nfc-emoney/src';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useInvalidateWorkspace,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePrivacyStore, useSessionStore } from '../../src/stores';

export default function ScanEmoneyScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const { walletId: paramWalletId } = useLocalSearchParams<{ walletId?: string }>();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const invalidate = useInvalidateWorkspace();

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
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const canManage = activeRole === 'admin' || activeRole === 'co_admin';
  const canRecord = activeRole !== 'viewer';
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

  async function handleStartScan() {
    setStatusMessage(null);
    setDecodedScan(null);
    setSyncPreview(null);
    const enabled = await isNfcEnabled();
    setNfcEnabled(enabled);
    if (!enabled) {
      setStatusMessage('Turn on Android NFC first, then tap Start NFC Scan.');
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
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : 'Could not read card. Hold it flat near the back camera NFC sensor.',
      );
    } finally {
      setIsScanning(false);
    }
  }

  async function handleSaveAndSync() {
    if (!activeWorkspaceId || !decodedScan || !syncPreview || !canRecord) return;
    const nowIso = decodedScan.scannedAtIso;

    if (!matchedWalletId) {
      if (!canManage) {
        setStatusMessage('Only workspace Admins or Co-Admins can register new e-money cards.');
        return;
      }
      mobileRepository.createWallet({
        workspaceId: activeWorkspaceId,
        name: `${getEmoneyIssuerLabel(decodedScan.issuer)}${decodedScan.cardLast4 ? ` ••${decodedScan.cardLast4}` : ''}`,
        type: 'e_money',
        openingBalanceMinor: decodedScan.balanceMinor,
        currencyCode: 'IDR',
        colorToken: decodedScan.issuer === 'bca_flazz' ? 'cobalt' : 'amber',
        iconKey: 'card',
        emoneyIssuer: decodedScan.issuer,
        cardUidHash: decodedScan.cardUidHash,
        cardLast4: decodedScan.cardLast4,
        lastNfcSyncedAt: nowIso,
      });
      await invalidate(activeWorkspaceId);
      router.back();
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
    router.back();
  }

  async function handleManualFallbackSave() {
    if (!activeWorkspaceId || !paramWallet || !canManage) return;
    const targetMinor = Number.parseInt(manualBalanceText.replace(/[^0-9-]/g, ''), 10);
    if (Number.isNaN(targetMinor) || targetMinor < 0) {
      setStatusMessage('Enter a valid non-negative rupiah amount.');
      return;
    }
    mobileRepository.reconcileWalletBalanceWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId: paramWallet.id,
      actualPhysicalBalanceMinor: targetMinor,
      createdBy: userId,
    });
    await invalidate(activeWorkspaceId);
    router.back();
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={styles.content}
    >
      <View
        style={[
          styles.illustrationBox,
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderRadius: radii.lg,
          },
        ]}
      >
        <View style={[styles.phoneOutline, { borderColor: tokens.borderControl }]}>
          <View style={[styles.cameraBump, { backgroundColor: tokens.borderControl }]} />
          <View style={[styles.emoneyCardGraphic, { backgroundColor: tokens.accent }]}>
            <Text style={[styles.graphicTitle, { color: tokens.onAccent }]}>e-money</Text>
            <Text style={[styles.graphicSub, { color: tokens.onAccent }]}>NFC Chip</Text>
          </View>
        </View>
        <Text style={[styles.heroTitle, { color: tokens.textPrimary }]}>Hold Your Card</Text>
        <Text style={[styles.heroDesc, { color: tokens.textSecondary }]}>
          Place the card behind your phone near the camera sensor and keep it steady until the read
          completes.
        </Text>
        <Text style={[styles.supportedText, { color: tokens.textMuted }]}>
          Supported: Mandiri e-money, BCA Flazz, BNI TapCash, BRI BRIZZI, JakCard, MegaCash, and KMT
          Commuter.
        </Text>
      </View>

      {statusMessage ? (
        <View
          style={[
            styles.noticeBox,
            {
              backgroundColor: tokens.surfaceElevated,
              borderColor: tokens.warning,
              borderRadius: radii.md,
            },
          ]}
        >
          <Text style={[styles.helper, { color: tokens.textPrimary }]}>{statusMessage}</Text>
        </View>
      ) : null}

      {!nfcLinked || nfcSupported === false ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.md,
            },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            NFC Reader Unavailable on This Build/Device
          </Text>
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            {!nfcLinked
              ? 'Native Android NFC scanning runs in the compiled APK build.'
              : 'This device does not report NFC hardware support.'}
          </Text>
          {paramWallet && canManage ? (
            <>
              <TextInput
                value={manualBalanceText}
                onChangeText={setManualBalanceText}
                keyboardType="numeric"
                placeholder="Manual latest card balance (IDR)"
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.bg,
                    borderColor: tokens.borderControl,
                    color: tokens.textPrimary,
                    borderRadius: radii.sm,
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleManualFallbackSave()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.sm },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                  Update Balance Manually
                </Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : nfcEnabled === false ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.md,
            },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            Android NFC is Off
          </Text>
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            Enable NFC in Android settings to scan card balances and readable chip history.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void openNfcSettings()}
            style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.sm }]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>Open NFC Settings</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={isScanning}
          onPress={() => void handleStartScan()}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: isScanning ? tokens.surfaceElevated : tokens.accent,
              borderRadius: radii.full,
            },
          ]}
        >
          <Text
            style={[styles.btnText, { color: isScanning ? tokens.textPrimary : tokens.onAccent }]}
          >
            {isScanning ? 'Waiting for Card...' : 'Start NFC Scan'}
          </Text>
        </Pressable>
      )}

      {decodedScan && syncPreview ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.accent,
              borderRadius: radii.md,
            },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            Scan Result Preview
          </Text>
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            {getEmoneyIssuerLabel(decodedScan.issuer)}
            {decodedScan.cardLast4 ? ` · ••${decodedScan.cardLast4}` : ''}
          </Text>
          <Text style={[styles.previewBalance, { color: tokens.textPrimary }]}>
            {isBalanceVisible ? formatMoney(decodedScan.balanceMinor, 'IDR') : DEFAULT_BALANCE_MASK}
          </Text>

          {!matchedWalletId ? (
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {canManage
                ? 'Unregistered card detected. Tap below to add it to your E-Money Cards stack.'
                : 'This card is not assigned to you. Only Admins or Co-Admins can add new cards.'}
            </Text>
          ) : syncPreview.transactionsToRecord.length === 0 ? (
            <Text style={[styles.helper, { color: tokens.income }]}>
              Card balance and history are already up to date.
            </Text>
          ) : (
            <View style={{ gap: 6 }}>
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                {syncPreview.usedBalanceDeltaFallback
                  ? 'Chip locked history reads. Recording automatic balance difference:'
                  : `New chip history entries (${syncPreview.transactionsToRecord.length}):`}
              </Text>
              {syncPreview.transactionsToRecord.map((row) => (
                <View
                  key={row.dedupeHash}
                  style={[styles.previewRow, { borderTopColor: tokens.borderSubtle }]}
                >
                  <Text style={[styles.rowLabel, { color: tokens.textPrimary }]}>
                    {row.merchantName}
                  </Text>
                  <Text
                    style={[
                      styles.rowLabel,
                      { color: row.type === 'income' ? tokens.income : tokens.expense },
                    ]}
                  >
                    {isBalanceVisible
                      ? `${row.type === 'income' ? '+' : '-'}${formatMoney(row.amountMinor, 'IDR')}`
                      : DEFAULT_BALANCE_MASK}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {canRecord && (matchedWalletId || canManage) ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleSaveAndSync()}
              style={[
                styles.primaryBtn,
                { backgroundColor: tokens.accent, borderRadius: radii.sm },
              ]}
            >
              <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                {matchedWalletId ? 'Save & Sync' : 'Add E-Money Card'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 48 },
  illustrationBox: {
    borderWidth: 1,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  phoneOutline: {
    width: 120,
    height: 158,
    borderWidth: 2,
    borderRadius: 18,
    padding: 10,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    marginBottom: 4,
  },
  cameraBump: {
    width: 28,
    height: 10,
    borderRadius: 5,
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
  },
  emoneyCardGraphic: {
    width: 118,
    height: 74,
    borderRadius: 10,
    padding: 10,
    justifyContent: 'space-between',
    marginLeft: 32,
  },
  graphicTitle: { fontSize: 13, fontWeight: '700' },
  graphicSub: { fontSize: 10, fontWeight: '600' },
  heroTitle: { fontSize: 20, fontWeight: '700' },
  heroDesc: { fontSize: 13, textAlign: 'center' },
  supportedText: { fontSize: 12, textAlign: 'center' },
  noticeBox: { borderWidth: 1, padding: spacing.md },
  card: { borderWidth: 1, padding: spacing.md, gap: spacing.sm },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  helper: { fontSize: 12 },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  btnText: { fontSize: 14, fontWeight: '700' },
  previewBalance: { fontSize: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
  },
  rowLabel: { fontSize: 13, fontWeight: '600' },
});
