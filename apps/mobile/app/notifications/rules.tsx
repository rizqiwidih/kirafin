import {
  BUILTIN_INDONESIAN_NOTIFICATION_RULES,
  formatMoney,
  type NotificationRuleSpec,
  parseAndroidNotification,
  type TxType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  isNativeNotificationModuleLinked,
  isNotificationAccessEnabled,
  openNotificationAccessSettings,
} from '../../modules/kirafin-notif-listener/src';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useInvalidateWorkspace,
  useNotificationRulesQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import {
  drainAndProcessAndroidNotifications,
  syncNotificationSettingsToNative,
} from '../../src/services/notificationCapture';
import { useCaptureStore, usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

interface GroupedProviderItem {
  readonly providerName: string;
  readonly isEnabled: boolean;
  readonly defaultWalletId: string | null;
  readonly rules: readonly NotificationRuleSpec[];
}

export default function NotificationRulesScreen() {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';

  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const userId = useSessionStore((s) => s.user.id);
  const invalidate = useInvalidateWorkspace();

  const masterEnabled = useCaptureStore((s) => s.notificationListenerEnabled);
  const captureMode = useCaptureStore((s) => s.notificationCaptureMode);
  const setListenerEnabled = useCaptureStore((s) => s.setListenerEnabled);
  const setCaptureMode = useCaptureStore((s) => s.setCaptureMode);

  const rulesQuery = useNotificationRulesQuery(activeWorkspaceId);
  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const rules = rulesQuery.data ?? [];
  const wallets = walletsQuery.data ?? [];

  const [accessGranted, setAccessGranted] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [customPackage, setCustomPackage] = useState('com.bca');
  const [customProvider, setCustomProvider] = useState('Bank Kustom');
  const [customTxType, setCustomTxType] = useState<TxType>('expense');
  const [customWalletId, setCustomWalletId] = useState<string | null>(null);
  const [customAmountRegex, setCustomAmountRegex] = useState('(?:Rp\\.?|IDR)\\s*([0-9][0-9.,]*)');
  const [customMerchantRegex, setCustomMerchantRegex] = useState(
    '(?:di|ke)\\s+([A-Za-z0-9 .&/_-]{2,40})',
  );
  const [customIncludes, setCustomIncludes] = useState('pembayaran,qris,transfer');
  const [customExcludes, setCustomExcludes] = useState('promo,otp');

  const [testPkg, setTestPkg] = useState('com.shopee.id.pay');
  const [testTitle, setTestTitle] = useState('ShopeePay');
  const [testBody, setTestBody] = useState('Transfer ke SeaBank Widi sebesar Rp250.000 berhasil');

  useEffect(() => {
    const refreshPermission = () => {
      void isNotificationAccessEnabled().then(setAccessGranted);
    };
    refreshPermission();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermission();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    void syncNotificationSettingsToNative({
      workspaceId: activeWorkspaceId,
      enabled: masterEnabled,
      mode: captureMode,
    });
  }, [activeWorkspaceId, captureMode, masterEnabled]);

  const groupedProviders = useMemo<GroupedProviderItem[]>(() => {
    const map = new Map<string, NotificationRuleSpec[]>();
    for (const rule of rules) {
      const list = map.get(rule.providerName) ?? [];
      list.push(rule);
      map.set(rule.providerName, list);
    }
    return Array.from(map.entries()).map(([providerName, providerRules]) => ({
      providerName,
      isEnabled: providerRules.some((r) => r.isEnabled),
      defaultWalletId:
        providerRules.find((r) => Boolean(r.defaultWalletId))?.defaultWalletId ?? null,
      rules: providerRules,
    }));
  }, [rules]);

  const liveTestResult = useMemo(() => {
    const activeSet: readonly NotificationRuleSpec[] =
      rules.length > 0 ? rules : BUILTIN_INDONESIAN_NOTIFICATION_RULES;
    return parseAndroidNotification(
      {
        packageName: testPkg.trim(),
        title: testTitle.trim(),
        body: testBody.trim(),
        receivedAtIso: new Date().toISOString(),
      },
      activeSet,
    );
  }, [rules, testBody, testPkg, testTitle]);

  async function handleDrainNow() {
    if (!activeWorkspaceId) return;
    void triggerHaptic('light');
    const result = await drainAndProcessAndroidNotifications({
      workspaceId: activeWorkspaceId,
      userId,
      mode: captureMode,
    });
    setStatusMessage(
      isId
        ? `Antrean diperiksa: ${result.autoSavedCount} tersimpan otomatis, ${result.draftQueuedCount} masuk draft.`
        : `Queue checked: ${result.autoSavedCount} auto-saved, ${result.draftQueuedCount} queued as drafts.`,
    );
    await invalidate(activeWorkspaceId);
  }

  async function handleToggleProvider(providerName: string, nextEnabled: boolean) {
    if (!activeWorkspaceId) return;
    void triggerHaptic('light');
    mobileRepository.setProviderNotificationPreferences({
      workspaceId: activeWorkspaceId,
      providerName,
      isEnabled: nextEnabled,
    });
    await syncNotificationSettingsToNative({
      workspaceId: activeWorkspaceId,
      enabled: masterEnabled,
      mode: captureMode,
    });
    await invalidate(activeWorkspaceId);
  }

  async function handleCycleProviderWallet(item: GroupedProviderItem) {
    if (!activeWorkspaceId || wallets.length === 0) return;
    void triggerHaptic('light');
    const currentIndex = wallets.findIndex((w) => w.id === item.defaultWalletId);
    const nextWallet =
      currentIndex === -1
        ? wallets[0]
        : currentIndex === wallets.length - 1
          ? null
          : (wallets[currentIndex + 1] ?? null);
    mobileRepository.setProviderNotificationPreferences({
      workspaceId: activeWorkspaceId,
      providerName: item.providerName,
      defaultWalletId: nextWallet?.id ?? null,
    });
    await invalidate(activeWorkspaceId);
  }

  async function handleSaveCustomRule() {
    if (!activeWorkspaceId) return;
    if (!customPackage.trim() || !customProvider.trim() || !customAmountRegex.trim()) {
      setStatusMessage(
        isId
          ? 'Nama paket aplikasi, nama penyedia, dan pola nominal wajib diisi.'
          : 'App package, provider name, and amount pattern are required.',
      );
      return;
    }

    mobileRepository.upsertNotificationRule({
      workspaceId: activeWorkspaceId,
      packageName: customPackage.trim(),
      providerName: customProvider.trim(),
      defaultWalletId: customWalletId ?? null,
      txType: customTxType,
      amountRegex: customAmountRegex.trim(),
      merchantRegex: customMerchantRegex.trim() || null,
      includeKeywords: customIncludes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      excludeKeywords: customExcludes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      isBuiltin: false,
      isEnabled: true,
    });
    void triggerHaptic('success');
    setStatusMessage(
      isId ? 'Aturan notifikasi kustom berhasil disimpan.' : 'Custom notification rule saved.',
    );
    await syncNotificationSettingsToNative({
      workspaceId: activeWorkspaceId,
      enabled: masterEnabled,
      mode: captureMode,
    });
    await invalidate(activeWorkspaceId);
  }

  const nativeReady = isNativeNotificationModuleLinked();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={[
        styles.container,
        { paddingBottom: Math.max(spacing.xxl, insets.bottom + 28) },
      ]}
    >
      {statusMessage ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.accent },
          ]}
        >
          <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>{statusMessage}</Text>
        </View>
      ) : null}

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <View style={styles.headerBadgeRow}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: accessGranted ? 'rgba(22, 163, 74, 0.16)' : tokens.surfaceElevated,
                borderColor: accessGranted ? '#16A34A' : tokens.borderControl,
              },
            ]}
          >
            {accessGranted ? (
              <CheckCircle2 size={14} color="#22C55E" strokeWidth={2.2} />
            ) : (
              <Bell size={14} color={tokens.textSecondary} strokeWidth={2} />
            )}
            <Text
              style={[
                styles.statusPillText,
                { color: accessGranted ? '#4ADE80' : tokens.textSecondary },
              ]}
            >
              {accessGranted
                ? isId
                  ? 'Izin Notifikasi Aktif'
                  : 'Notification Access Active'
                : nativeReady
                  ? isId
                    ? 'Izin Android Belum Aktif'
                    : 'Android Access Not Granted'
                  : isId
                    ? 'Memerlukan Build APK Android'
                    : 'Requires Android APK'}
            </Text>
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          {isId ? 'Pencatatan Otomatis Notifikasi' : 'Automatic Notification Capture'}
        </Text>
        <Text style={[styles.helperText, { color: tokens.textSecondary }]}>
          {isId
            ? 'Notifikasi bank & e-wallet diproses langsung di HP tanpa dikirim ke server. Jika dompet penyedia belum ada, dompet akan dibuat otomatis.'
            : 'Bank and e-wallet notifications are parsed locally on-device and never uploaded. Missing provider wallets are created automatically.'}
        </Text>

        <View style={styles.rowBetween}>
          <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
            {isId ? 'Aktifkan Pembaca Notifikasi' : 'Enable Notification Capture'}
          </Text>
          <Switch
            value={masterEnabled}
            onValueChange={(next) => {
              void triggerHaptic('light');
              setListenerEnabled(next);
            }}
          />
        </View>

        <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>
          {isId ? 'Cara Menyimpan Transaksi' : 'Capture Behavior'}
        </Text>
        <View style={styles.modeRow}>
          {(['auto_save', 'draft_queue'] as const).map((modeOption) => {
            const active = captureMode === modeOption;
            return (
              <Pressable
                key={modeOption}
                accessibilityRole="button"
                onPress={() => {
                  void triggerHaptic('light');
                  setCaptureMode(modeOption);
                }}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                    borderColor: active ? tokens.accent : tokens.borderControl,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.modeChipText,
                    { color: active ? tokens.onAccent : tokens.textPrimary },
                  ]}
                >
                  {modeOption === 'auto_save'
                    ? isId
                      ? 'Simpan Langsung'
                      : 'Auto-Save'
                    : isId
                      ? 'Tinjau di Draft'
                      : 'Draft Queue'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.modeRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => void openNotificationAccessSettings()}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: !accessGranted ? tokens.accent : tokens.surfaceElevated,
                borderColor: !accessGranted ? tokens.accent : tokens.borderControl,
              },
            ]}
          >
            <Text
              style={[
                styles.btnText,
                { color: !accessGranted ? tokens.onAccent : tokens.textPrimary },
              ]}
            >
              {isId ? 'Buka Izin Notifikasi HP' : 'Open Notification Access'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleDrainNow()}
            style={[
              styles.secondaryBtn,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
              {isId ? 'Periksa Antrean' : 'Check Queue'}
            </Text>
          </Pressable>
        </View>

        <View style={[styles.privacyNote, { backgroundColor: tokens.bg }]}>
          <ShieldCheck size={15} color={tokens.accent} strokeWidth={2} />
          <Text style={[styles.helperText, { color: tokens.textMuted, flex: 1 }]}>
            {isId
              ? 'Transfer antar dompet (misal ShopeePay ke SeaBank) otomatis digabung agar saldo tidak terhitung ganda.'
              : 'Internal transfers (e.g. ShopeePay to SeaBank) are matched automatically to avoid double counting.'}
          </Text>
        </View>
      </View>

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          {isId
            ? `Bank & E-Wallet yang Dipantau (${groupedProviders.length})`
            : `Monitored Banks & E-Wallets (${groupedProviders.length})`}
        </Text>
        <Text style={[styles.helperText, { color: tokens.textSecondary }]}>
          {isId
            ? 'Ketuk tombol dompet pada tiap bank jika ingin mengarahkan hasil catatan ke dompet tertentu.'
            : 'Tap the wallet chip on any provider to route its transactions to a specific wallet.'}
        </Text>
        {groupedProviders.map((item) => {
          const mappedWallet = wallets.find((w) => w.id === item.defaultWalletId);
          return (
            <View
              key={item.providerName}
              style={[
                styles.ruleRow,
                { backgroundColor: tokens.bg, borderColor: tokens.borderSubtle },
              ]}
            >
              <View style={styles.ruleInfo}>
                <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
                  {item.providerName}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleCycleProviderWallet(item)}
                  style={[
                    styles.walletMapBtn,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
                  ]}
                >
                  <Text style={[styles.btnText, { color: tokens.textSecondary }]}>
                    {mappedWallet
                      ? `${isId ? 'Dompet' : 'Wallet'}: ${mappedWallet.name}`
                      : isId
                        ? `Otomatis cocokkan ke ${item.providerName}`
                        : `Auto-match ${item.providerName} wallet`}
                  </Text>
                </Pressable>
              </View>
              <Switch
                value={item.isEnabled}
                onValueChange={(nextVal) => void handleToggleProvider(item.providerName, nextVal)}
              />
            </View>
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => setShowAdvanced((prev) => !prev)}
        style={[
          styles.advancedToggle,
          { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
        ]}
      >
        <View style={styles.advancedToggleLeft}>
          <SlidersHorizontal size={16} color={tokens.textSecondary} strokeWidth={2} />
          <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
            {isId
              ? 'Mode Lanjutan (Uji Format & Aturan Kustom)'
              : 'Advanced Mode (Simulator & Custom Rules)'}
          </Text>
        </View>
        {showAdvanced ? (
          <ChevronUp size={18} color={tokens.textSecondary} strokeWidth={2} />
        ) : (
          <ChevronDown size={18} color={tokens.textSecondary} strokeWidth={2} />
        )}
      </Pressable>

      {showAdvanced ? (
        <>
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {isId ? 'Simulasi Uji Notifikasi' : 'Notification Parser Simulator'}
            </Text>
            <TextInput
              value={testPkg}
              onChangeText={setTestPkg}
              placeholder={isId ? 'Package aplikasi (mis. com.bca)' : 'Package name'}
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <TextInput
              value={testTitle}
              onChangeText={setTestTitle}
              placeholder={isId ? 'Judul notifikasi' : 'Notification title'}
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <TextInput
              value={testBody}
              onChangeText={setTestBody}
              placeholder={isId ? 'Isi teks notifikasi' : 'Notification text'}
              multiline
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                styles.multilineInput,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <View
              style={[
                styles.testResultBox,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderSubtle },
              ]}
            >
              {liveTestResult ? (
                <Text style={[styles.bodyText, { color: tokens.income }]}>
                  {isId ? 'Cocok' : 'Matched'} {liveTestResult.providerName} (
                  {liveTestResult.txType === 'income'
                    ? isId
                      ? 'Masuk'
                      : 'Income'
                    : isId
                      ? 'Keluar'
                      : 'Expense'}
                  ): {formatMoney(liveTestResult.amountMinor, 'IDR')}
                  {liveTestResult.merchantName ? ` · ${liveTestResult.merchantName}` : ''}
                </Text>
              ) : (
                <Text style={[styles.helperText, { color: tokens.textMuted }]}>
                  {isId
                    ? 'Teks belum cocok dengan aturan penyedia aktif atau terfilter promo/OTP.'
                    : 'No rule matched or filtered as promo/OTP.'}
                </Text>
              )}
            </View>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {isId ? 'Tambah Aturan Aplikasi Kustom' : 'Add Custom App Rule'}
            </Text>
            <TextInput
              value={customPackage}
              onChangeText={setCustomPackage}
              placeholder={
                isId ? 'Nama package Android (mis. com.bank.id)' : 'Android package name'
              }
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <TextInput
              value={customProvider}
              onChangeText={setCustomProvider}
              placeholder={isId ? 'Nama bank atau dompet' : 'Provider label'}
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <View style={styles.modeRow}>
              {(['expense', 'income'] as const).map((typeOption) => {
                const active = customTxType === typeOption;
                return (
                  <Pressable
                    key={typeOption}
                    accessibilityRole="button"
                    onPress={() => setCustomTxType(typeOption)}
                    style={[
                      styles.smallPill,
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
                      {typeOption === 'expense'
                        ? isId
                          ? 'Pengeluaran'
                          : 'Expense'
                        : isId
                          ? 'Pemasukan'
                          : 'Income'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.modeRow}>
              {wallets.map((w) => {
                const active = (customWalletId ?? wallets[0]?.id) === w.id;
                return (
                  <Pressable
                    key={w.id}
                    accessibilityRole="button"
                    onPress={() => setCustomWalletId(w.id)}
                    style={[
                      styles.smallPill,
                      {
                        backgroundColor: active ? tokens.surfaceElevated : tokens.bg,
                        borderColor: active ? tokens.accent : tokens.borderControl,
                      },
                    ]}
                  >
                    <Text style={[styles.btnText, { color: tokens.textPrimary }]}>{w.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={customAmountRegex}
              onChangeText={setCustomAmountRegex}
              placeholder="Regex nominal"
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <TextInput
              value={customMerchantRegex}
              onChangeText={setCustomMerchantRegex}
              placeholder="Regex merchant (opsional)"
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <TextInput
              value={customIncludes}
              onChangeText={setCustomIncludes}
              placeholder={isId ? 'Kata kunci wajib (pisah koma)' : 'Required keywords'}
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <TextInput
              value={customExcludes}
              onChangeText={setCustomExcludes}
              placeholder={isId ? 'Kata kunci diabaikan (pisah koma)' : 'Ignored keywords'}
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleSaveCustomRule()}
              style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
            >
              <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
                {isId ? 'Simpan Aturan Kustom' : 'Save Custom Rule'}
              </Text>
            </Pressable>
          </View>
        </>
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
  headerBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusPillText: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans_600SemiBold',
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: 'PlusJakartaSans_700Bold',
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans_600SemiBold',
    marginTop: 4,
  },
  bodyText: {
    fontSize: 14,
    fontFamily: 'PlusJakartaSans_600SemiBold',
  },
  helperText: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: 'PlusJakartaSans_400Regular',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TOUCH_TARGET_MIN_PX,
  },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  modeChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  smallPill: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  modeChipText: {
    fontSize: 13,
    fontFamily: 'PlusJakartaSans_600SemiBold',
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  primaryBtnText: {
    fontSize: 14,
    fontFamily: 'PlusJakartaSans_700Bold',
  },
  btnText: {
    fontSize: 12,
    fontFamily: 'PlusJakartaSans_600SemiBold',
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: radii.md,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  ruleInfo: {
    flex: 1,
    gap: 4,
  },
  walletMapBtn: {
    alignSelf: 'flex-start',
    minHeight: 34,
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: 10,
    justifyContent: 'center',
    marginTop: 2,
  },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    minHeight: TOUCH_TARGET_MIN_PX + 4,
  },
  advancedToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: 'PlusJakartaSans_400Regular',
  },
  multilineInput: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  testResultBox: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 12,
  },
});
