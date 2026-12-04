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
  type InstalledApp,
  isNativeNotificationModuleLinked,
  isNotificationAccessEnabled,
  listInstalledApps,
  openNotificationAccessSettings,
} from '../../modules/kirafin-notif-listener/src';
import { SectionHeader } from '../../src/components/v2/Headers';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useInvalidateWorkspace,
  useNotificationAppSettingsQuery,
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
  const appSettingsQuery = useNotificationAppSettingsQuery(activeWorkspaceId);
  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const rules = rulesQuery.data ?? [];
  const wallets = walletsQuery.data ?? [];
  const appSettings = appSettingsQuery.data ?? [];

  const [accessGranted, setAccessGranted] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [providerSearch, setProviderSearch] = useState('');
  const [installedApps, setInstalledApps] = useState<InstalledApp[]>([]);
  const [installedAppsLoading, setInstalledAppsLoading] = useState(false);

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
    if (!isNativeNotificationModuleLinked()) return;
    let active = true;
    setInstalledAppsLoading(true);
    void listInstalledApps()
      .then((apps) => {
        if (active) setInstalledApps(apps);
      })
      .finally(() => {
        if (active) setInstalledAppsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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

  const visibleProviders = groupedProviders.filter((item) =>
    item.providerName.toLowerCase().includes(providerSearch.trim().toLowerCase()),
  );
  const enabledProviderCount = groupedProviders.filter((item) => item.isEnabled).length;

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

  async function handleRevokeConsent() {
    void triggerHaptic('warning');
    setListenerEnabled(false);
    await syncNotificationSettingsToNative({
      workspaceId: activeWorkspaceId ?? '',
      enabled: false,
      mode: captureMode,
    });
    setStatusMessage(
      isId
        ? 'Pencatatan otomatis dihentikan. Izin sistem tetap bisa dicabut dari pengaturan Android.'
        : 'Automatic capture stopped. You can still revoke system access in Android settings.',
    );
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

  async function handleToggleInstalledApp(app: InstalledApp) {
    if (!activeWorkspaceId) return;
    const setting = appSettings.find((row) => row.packageName === app.packageName);
    const hasProviderRule = rules.some(
      (rule) =>
        !rule.deletedAt &&
        (rule.packageName === app.packageName ||
          (rule.packageAliases ?? []).includes(app.packageName)),
    );
    const currentlyEnabled = setting?.isEnabled ?? hasProviderRule;
    void triggerHaptic('light');
    mobileRepository.setNotificationAppEnabled({
      workspaceId: activeWorkspaceId,
      packageName: app.packageName,
      appLabel: app.label,
      isEnabled: !currentlyEnabled,
      kind: hasProviderRule ? 'finance' : 'other',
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
                backgroundColor: tokens.surfaceElevated,
                borderColor: accessGranted ? tokens.income : tokens.borderControl,
              },
            ]}
          >
            {accessGranted ? (
              <CheckCircle2 size={14} color={tokens.income} strokeWidth={2.2} />
            ) : (
              <Bell size={14} color={tokens.textSecondary} strokeWidth={2} />
            )}
            <Text
              style={[
                styles.statusPillText,
                { color: accessGranted ? tokens.income : tokens.textSecondary },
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

        <SectionHeader
          title={isId ? 'Pencatatan Otomatis Notifikasi' : 'Automatic Notification Capture'}
        />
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
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleRevokeConsent()}
            style={[
              styles.secondaryBtn,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.expense },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.expense }]}>
              {isId ? 'Cabut persetujuan' : 'Revoke consent'}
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
        <SectionHeader
          title={
            isId
              ? `Bank & E-Wallet yang Dipantau (${groupedProviders.length})`
              : `Monitored Banks & E-Wallets (${groupedProviders.length})`
          }
        />
        <Text style={[styles.helperText, { color: tokens.textSecondary }]}>
          {isId
            ? 'Hanya aplikasi yang kamu centang yang dibaca. Bisa diubah kapan saja.'
            : 'Only checked apps are read. Change this any time.'}
        </Text>
        <TextInput
          value={providerSearch}
          onChangeText={setProviderSearch}
          placeholder={isId ? 'Cari aplikasi' : 'Search apps'}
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
        <View style={styles.providerGrid}>
          {visibleProviders.map((item) => (
            <Pressable
              key={`tile-${item.providerName}`}
              accessibilityRole="button"
              accessibilityState={{ selected: item.isEnabled }}
              accessibilityLabel={item.providerName}
              onPress={() => void handleToggleProvider(item.providerName, !item.isEnabled)}
              style={styles.providerTile}
            >
              <View
                style={[
                  styles.providerIcon,
                  {
                    backgroundColor: item.isEnabled ? tokens.accent : tokens.surfaceElevated,
                    borderColor: item.isEnabled ? tokens.accent : tokens.borderSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.providerInitial,
                    { color: item.isEnabled ? tokens.onAccent : tokens.textSecondary },
                  ]}
                >
                  {item.providerName.slice(0, 1).toUpperCase()}
                </Text>
                {item.isEnabled ? (
                  <View style={[styles.checkBadge, { backgroundColor: tokens.income }]}>
                    <CheckCircle2 size={11} color={tokens.onAccent} strokeWidth={3} />
                  </View>
                ) : null}
              </View>
              <Text numberOfLines={1} style={[styles.providerName, { color: tokens.textPrimary }]}>
                {item.providerName}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.rowBetween}>
          <Text style={[styles.helperText, { color: tokens.textSecondary }]}>
            {isId
              ? `Dipantau ${enabledProviderCount} aplikasi`
              : `Monitoring ${enabledProviderCount} apps`}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void openNotificationAccessSettings()}
            style={[
              styles.smallPill,
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
              {isId ? 'Ubah' : 'Change'}
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>
          {isId ? 'Dompet default per aplikasi' : 'Default wallet per app'}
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
              <Text
                style={[
                  styles.helperText,
                  { color: item.isEnabled ? tokens.income : tokens.textMuted },
                ]}
              >
                {item.isEnabled ? (isId ? 'Aktif' : 'Active') : isId ? 'Nonaktif' : 'Off'}
              </Text>
            </View>
          );
        })}
      </View>

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <SectionHeader
          title={
            isId
              ? `Semua Aplikasi Terpasang (${installedApps.length})`
              : `All Installed Apps (${installedApps.length})`
          }
        />
        <Text style={[styles.helperText, { color: tokens.textSecondary }]}>
          {isId
            ? 'Pilih aplikasi yang boleh dibaca. Aplikasi tanpa aturan akan masuk draft mentah.'
            : 'Choose which apps may be read. Apps without a rule become raw drafts.'}
        </Text>
        <TextInput
          value={providerSearch}
          onChangeText={setProviderSearch}
          placeholder={isId ? 'Cari aplikasi' : 'Search apps'}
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
        {installedAppsLoading ? (
          <Text style={[styles.helperText, { color: tokens.textMuted }]}>
            {isId ? 'Memuat aplikasi...' : 'Loading apps...'}
          </Text>
        ) : installedApps.length === 0 ? (
          <Text style={[styles.helperText, { color: tokens.textMuted }]}>
            {isId
              ? 'Daftar aplikasi hanya tersedia di build APK Android.'
              : 'The app list is only available in an Android APK build.'}
          </Text>
        ) : (
          installedApps
            .filter((app) =>
              `${app.label} ${app.packageName}`
                .toLowerCase()
                .includes(providerSearch.toLowerCase()),
            )
            .slice(0, 80)
            .map((app) => {
              const setting = appSettings.find((row) => row.packageName === app.packageName);
              const hasProviderRule = rules.some(
                (rule) =>
                  !rule.deletedAt &&
                  (rule.packageName === app.packageName ||
                    (rule.packageAliases ?? []).includes(app.packageName)),
              );
              const enabled = setting?.isEnabled ?? hasProviderRule;
              return (
                <Pressable
                  key={app.packageName}
                  accessibilityRole="button"
                  accessibilityState={{ selected: enabled }}
                  onPress={() => void handleToggleInstalledApp(app)}
                  style={[styles.installedAppRow, { borderColor: tokens.borderSubtle }]}
                >
                  <View
                    style={[
                      styles.installedAppInitial,
                      { backgroundColor: enabled ? tokens.accent : tokens.surfaceElevated },
                    ]}
                  >
                    <Text
                      style={{
                        color: enabled ? tokens.onAccent : tokens.textSecondary,
                        fontFamily: 'Sora_700Bold',
                      }}
                    >
                      {app.label.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.installedAppText}>
                    <Text
                      style={[styles.bodyText, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {app.label}
                    </Text>
                    <Text
                      style={[styles.helperText, { color: tokens.textMuted }]}
                      numberOfLines={1}
                    >
                      {app.packageName}
                    </Text>
                  </View>
                  {enabled ? (
                    <CheckCircle2 size={17} color={tokens.income} strokeWidth={2.4} />
                  ) : null}
                </Pressable>
              );
            })
        )}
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
            <SectionHeader
              title={isId ? 'Simulasi Uji Notifikasi' : 'Notification Parser Simulator'}
            />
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
            <SectionHeader title={isId ? 'Tambah Aturan Aplikasi Kustom' : 'Add Custom App Rule'} />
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
    borderRadius: radii.card,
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
    fontFamily: 'Sora_600SemiBold',
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: 'Sora_600SemiBold',
    marginTop: 4,
  },
  bodyText: {
    fontSize: 14,
    fontFamily: 'Sora_600SemiBold',
  },
  helperText: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: 'Sora_400Regular',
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
    fontFamily: 'Sora_600SemiBold',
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
    fontFamily: 'Sora_700Bold',
  },
  btnText: {
    fontSize: 12,
    fontFamily: 'Sora_600SemiBold',
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: radii.md,
  },
  providerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  providerTile: {
    width: '22%',
    alignItems: 'center',
    gap: 4,
  },
  providerIcon: {
    width: 52,
    height: 52,
    borderWidth: 1,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerInitial: {
    fontSize: 20,
    fontFamily: 'Sora_700Bold',
  },
  checkBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerName: {
    maxWidth: '100%',
    fontSize: 10,
    fontFamily: 'Sora_500Medium',
    textAlign: 'center',
  },
  installedAppRow: {
    minHeight: TOUCH_TARGET_MIN_PX,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: 1,
    paddingVertical: 6,
  },
  installedAppInitial: {
    width: 34,
    height: 34,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  installedAppText: { flex: 1 },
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
    minHeight: TOUCH_TARGET_MIN_PX,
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
    fontFamily: 'Sora_400Regular',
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
