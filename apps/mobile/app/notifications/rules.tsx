import {
  BUILTIN_INDONESIAN_NOTIFICATION_RULES,
  formatMoney,
  type NotificationRuleSpec,
  parseAndroidNotification,
  type TxType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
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
import { useCaptureStore, useSessionStore } from '../../src/stores';

export default function NotificationRulesScreen() {
  const { tokens } = useAppTheme();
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

  const [customPackage, setCustomPackage] = useState('com.bca');
  const [customProvider, setCustomProvider] = useState('Custom Rule');
  const [customTxType, setCustomTxType] = useState<TxType>('expense');
  const [customWalletId, setCustomWalletId] = useState<string | null>(null);
  const [customAmountRegex, setCustomAmountRegex] = useState('(?:Rp\\.?|IDR)\\s*([0-9][0-9.,]*)');
  const [customMerchantRegex, setCustomMerchantRegex] = useState(
    '(?:di|ke)\\s+([A-Za-z0-9 .&/_-]{2,40})',
  );
  const [customIncludes, setCustomIncludes] = useState('pembayaran,qris');
  const [customExcludes, setCustomExcludes] = useState('promo,otp');

  const [testPkg, setTestPkg] = useState('com.bca');
  const [testTitle, setTestTitle] = useState('myBCA');
  const [testBody, setTestBody] = useState(
    'Pembayaran QRIS berhasil sebesar Rp 45.000 di KOPI KENANGAN',
  );

  useEffect(() => {
    void isNotificationAccessEnabled().then(setAccessGranted);
  }, []);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    void syncNotificationSettingsToNative({
      workspaceId: activeWorkspaceId,
      enabled: masterEnabled,
      mode: captureMode,
    });
  }, [activeWorkspaceId, captureMode, masterEnabled]);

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

  async function handleSaveCustomRule() {
    if (!activeWorkspaceId) return;
    if (!customPackage.trim() || !customProvider.trim() || !customAmountRegex.trim()) {
      setStatusMessage('Package name, provider name, and amount regex are required.');
      return;
    }

    mobileRepository.upsertNotificationRule({
      workspaceId: activeWorkspaceId,
      packageName: customPackage.trim(),
      providerName: customProvider.trim(),
      defaultWalletId: customWalletId ?? wallets[0]?.id ?? null,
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
    setStatusMessage('Saved custom notification rule.');
    await invalidate(activeWorkspaceId);
  }

  async function handleDrainNow() {
    if (!activeWorkspaceId) return;
    const result = await drainAndProcessAndroidNotifications({
      workspaceId: activeWorkspaceId,
      userId,
      mode: captureMode,
    });
    setStatusMessage(
      `Processed queue: ${result.autoSavedCount} auto-saved, ${result.draftQueuedCount} queued.`,
    );
    await invalidate(activeWorkspaceId);
  }

  async function handleCycleRuleWallet(rule: NotificationRuleSpec) {
    if (!activeWorkspaceId || wallets.length === 0) return;
    const currentIndex = wallets.findIndex((w) => w.id === rule.defaultWalletId);
    const nextWallet = wallets[(currentIndex + 1) % wallets.length] ?? null;
    mobileRepository.setNotificationRuleWalletAndState({
      ruleId: rule.id,
      defaultWalletId: nextWallet?.id ?? null,
    });
    await invalidate(activeWorkspaceId);
  }

  async function handleToggleRule(rule: NotificationRuleSpec, nextEnabled: boolean) {
    if (!activeWorkspaceId) return;
    mobileRepository.setNotificationRuleWalletAndState({
      ruleId: rule.id,
      isEnabled: nextEnabled,
    });
    await invalidate(activeWorkspaceId);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.container}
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
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Android Notification Listener (On-Device)
        </Text>
        <Text style={[styles.helperText, { color: tokens.textSecondary }]}>
          Non-bank notifications are discarded immediately in memory and never uploaded to cloud
          servers.
        </Text>
        <Text style={[styles.helperText, { color: tokens.textMuted }]}>
          Native Module:{' '}
          {isNativeNotificationModuleLinked() ? 'Linked' : 'Requires APK Dev/Release Build'} | OS
          Access: {accessGranted ? 'Enabled' : 'Not Granted'}
        </Text>

        <View style={styles.rowBetween}>
          <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>Enable Bank Capture</Text>
          <Switch value={masterEnabled} onValueChange={setListenerEnabled} />
        </View>

        <View style={styles.modeRow}>
          {(['draft_queue', 'auto_save'] as const).map((modeOption) => {
            const active = captureMode === modeOption;
            return (
              <Pressable
                key={modeOption}
                accessibilityRole="button"
                onPress={() => setCaptureMode(modeOption)}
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
                    ? 'Auto-Save Immediately'
                    : 'Draft Confirmation Queue'}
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
              { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
              Open Android Notification Access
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
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Poll Queue Now</Text>
          </Pressable>
        </View>
      </View>

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Live Test Notification Box
        </Text>
        <TextInput
          value={testPkg}
          onChangeText={setTestPkg}
          placeholder="Package name (e.g. com.bca)"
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
          placeholder="Notification Title"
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
          placeholder="Notification Body"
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
              Matched {liveTestResult.providerName} ({liveTestResult.txType}):{' '}
              {formatMoney(liveTestResult.amountMinor, 'IDR')}
              {liveTestResult.merchantName ? ` at ${liveTestResult.merchantName}` : ''}
            </Text>
          ) : (
            <Text style={[styles.bodyText, { color: tokens.textMuted }]}>
              No rule matched (or excluded as promo/OTP).
            </Text>
          )}
        </View>
      </View>

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Custom Regex Rule Builder
        </Text>
        <TextInput
          value={customPackage}
          onChangeText={setCustomPackage}
          placeholder="Android package name"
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
          placeholder="Provider label"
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
          {(['expense', 'income', 'transfer'] as const).map((t) => {
            const active = customTxType === t;
            return (
              <Pressable
                key={t}
                accessibilityRole="button"
                onPress={() => setCustomTxType(t)}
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
                    styles.modeChipText,
                    { color: active ? tokens.onAccent : tokens.textPrimary },
                  ]}
                >
                  {t}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          value={customAmountRegex}
          onChangeText={setCustomAmountRegex}
          placeholder="Amount regex"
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
          placeholder="Merchant regex (optional)"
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
          placeholder="Include keywords (comma separated)"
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
          placeholder="Exclude keywords (comma separated)"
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
        {wallets.length > 0 ? (
          <View style={styles.modeRow}>
            {wallets.map((w) => {
              const selected = (customWalletId ?? wallets[0]?.id) === w.id;
              return (
                <Pressable
                  key={w.id}
                  accessibilityRole="button"
                  onPress={() => setCustomWalletId(w.id)}
                  style={[
                    styles.smallPill,
                    {
                      backgroundColor: selected ? tokens.accent : tokens.surfaceElevated,
                      borderColor: selected ? tokens.accent : tokens.borderControl,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      { color: selected ? tokens.onAccent : tokens.textPrimary },
                    ]}
                  >
                    {w.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleSaveCustomRule()}
          style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
        >
          <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>Save Custom Rule</Text>
        </Pressable>
      </View>

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Provider Rules & Wallet Mapping ({rules.length})
        </Text>
        {rules.map((rule) => {
          const mappedWallet = wallets.find((w) => w.id === rule.defaultWalletId);
          return (
            <View
              key={rule.id}
              style={[
                styles.ruleRow,
                { backgroundColor: tokens.bg, borderColor: tokens.borderSubtle },
              ]}
            >
              <View style={styles.ruleInfo}>
                <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
                  {rule.providerName} ({rule.txType})
                </Text>
                <Text style={[styles.helperText, { color: tokens.textMuted }]}>
                  {rule.packageName}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleCycleRuleWallet(rule)}
                  style={[
                    styles.walletMapBtn,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
                  ]}
                >
                  <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                    Wallet: {mappedWallet ? mappedWallet.name : (wallets[0]?.name ?? 'Unassigned')}
                  </Text>
                </Pressable>
              </View>
              <Switch
                value={rule.isEnabled}
                onValueChange={(nextVal) => void handleToggleRule(rule, nextVal)}
              />
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  bodyText: {
    fontSize: 14,
    fontWeight: '600',
  },
  helperText: {
    fontSize: 12,
    lineHeight: 18,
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
    borderRadius: radii.md,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  smallPill: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  modeChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  btnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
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
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    justifyContent: 'center',
    marginTop: 4,
  },
});
