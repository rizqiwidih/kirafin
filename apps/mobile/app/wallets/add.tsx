import {
  getDefaultIncludeInTotalBalance,
  getWalletCardHex,
  INDONESIAN_WALLET_PRESETS,
  PAYLATER_PROVIDER_PRESETS,
  type WalletPresetDefinition,
  type WalletType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useInvalidateWorkspace, useWalletGroupsQuery } from '../../src/hooks/useLedgerData';
import { useSessionStore } from '../../src/stores';

const CURRENCIES = ['IDR', 'USD', 'SGD', 'EUR', 'JPY', 'MYR', 'AUD'] as const;

export default function AddWalletWizardScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const invalidate = useInvalidateWorkspace();
  const groupsQuery = useWalletGroupsQuery(activeWorkspaceId);
  const groups = groupsQuery.data ?? [];

  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [walletType, setWalletType] = useState<WalletType>('bank');
  const [institutionCode, setInstitutionCode] = useState<string | null>(null);
  const [colorToken, setColorToken] = useState('cobalt');
  const [iconKey, setIconKey] = useState('bank');
  const [currencyCode, setCurrencyCode] = useState('IDR');
  const [openingBalanceText, setOpeningBalanceText] = useState('0');
  const [creditLimitText, setCreditLimitText] = useState('');
  const [dueDayText, setDueDayText] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [showGroupCreator, setShowGroupCreator] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);

  const canManage = activeRole === 'admin' || activeRole === 'co_admin';

  function selectPreset(preset: WalletPresetDefinition) {
    setName(preset.label);
    setWalletType(preset.walletType);
    setInstitutionCode(preset.institutionCode);
    setColorToken(preset.colorToken);
    setIconKey(preset.shortCode);
    setIncludeInTotal(getDefaultIncludeInTotalBalance(preset.walletType));
    setStep(2);
  }

  function selectCustomType(type: WalletType, defaultLabel: string, defaultColor: string) {
    setName(defaultLabel);
    setWalletType(type);
    setInstitutionCode(null);
    setColorToken(defaultColor);
    setIconKey(type === 'credit_card' ? 'CRD' : type === 'paylater' ? 'PAY' : 'WLT');
    setIncludeInTotal(getDefaultIncludeInTotalBalance(type));
    setStep(2);
  }

  async function handleCreateGroup() {
    if (!activeWorkspaceId || !newGroupName.trim()) return;
    const created = mobileRepository.upsertWalletGroupWithOutbox({
      workspaceId: activeWorkspaceId,
      name: newGroupName.trim(),
    });
    setSelectedGroupId(created.id);
    setNewGroupName('');
    setShowGroupCreator(false);
    await invalidate(activeWorkspaceId);
  }

  async function handleSaveWallet() {
    if (!activeWorkspaceId || !name.trim()) {
      setStatusError('Wallet name is required.');
      return;
    }
    setStatusError(null);
    const openingMinor = Number.parseInt(openingBalanceText.replace(/[^0-9-]/g, ''), 10) || 0;
    const creditLimitMinor =
      (walletType === 'credit_card' || walletType === 'paylater') && creditLimitText.trim()
        ? Number.parseInt(creditLimitText.replace(/\D/g, ''), 10) || null
        : null;
    const dueDayParsed = Number.parseInt(dueDayText.replace(/\D/g, ''), 10);
    const dueDay =
      (walletType === 'credit_card' || walletType === 'paylater') &&
      dueDayParsed >= 1 &&
      dueDayParsed <= 31
        ? dueDayParsed
        : null;

    mobileRepository.createWallet({
      workspaceId: activeWorkspaceId,
      walletGroupId: selectedGroupId,
      name: name.trim(),
      type: walletType,
      currencyCode,
      openingBalanceMinor: openingMinor,
      includeInTotalBalance: includeInTotal,
      creditLimitMinor,
      dueDay,
      institutionCode,
      colorToken,
      iconKey,
    });
    await invalidate(activeWorkspaceId);
    router.back();
  }

  if (!canManage) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg, padding: spacing.lg }]}>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Restricted Access</Text>
        <Text style={[styles.helper, { color: tokens.textSecondary }]}>
          Only workspace Admins or Co-Admins can create wallets or wallet groups.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.stepTag, { color: tokens.textSecondary }]}>Step {step} / 2</Text>

      {step === 1 ? (
        <>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            Indonesian Banks &amp; E-Wallets
          </Text>
          <View style={styles.grid}>
            {INDONESIAN_WALLET_PRESETS.map((preset) => (
              <Pressable
                key={preset.id}
                accessibilityRole="button"
                onPress={() => selectPreset(preset)}
                style={[
                  styles.presetTile,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderRadius: radii.md,
                  },
                ]}
              >
                <View
                  style={[
                    styles.presetIconBox,
                    {
                      backgroundColor: getWalletCardHex(preset.colorToken),
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text style={styles.presetCode}>{preset.shortCode}</Text>
                </View>
                <Text numberOfLines={1} style={[styles.presetLabel, { color: tokens.textPrimary }]}>
                  {preset.label}
                </Text>
                {preset.hasAutoNotification ? (
                  <View style={[styles.autoDot, { backgroundColor: tokens.income }]} />
                ) : null}
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => selectCustomType('cash', '', 'emerald')}
              style={[
                styles.presetTile,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  borderStyle: 'dashed',
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[styles.plusSymbol, { color: tokens.textPrimary }]}>+</Text>
              <Text style={[styles.presetLabel, { color: tokens.textPrimary }]}>Other</Text>
            </Pressable>
          </View>

          <View style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: tokens.income }]} />
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              Transactions can be auto-logged from Android notifications.
            </Text>
          </View>

          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Other Types</Text>
          <View style={styles.rowCardList}>
            <Pressable
              accessibilityRole="button"
              onPress={() => selectCustomType('credit_card', 'Credit Card', 'slate')}
              style={[
                styles.typeListRow,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>Credit Card</Text>
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                Limit, due date, installments
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() =>
                selectPreset(
                  PAYLATER_PROVIDER_PRESETS[0] ?? {
                    id: 'paylater',
                    label: 'PayLater',
                    shortCode: 'PAY',
                    institutionCode: 'paylater',
                    walletType: 'paylater',
                    colorToken: 'crimson',
                    iconKey: 'clock',
                    hasAutoNotification: false,
                  },
                )
              }
              style={[
                styles.typeListRow,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>PayLater</Text>
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                GoPay Later, Kredivo, SPayLater
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/wallets/scan-emoney')}
              style={[
                styles.typeListRow,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                E-Money Card (NFC Scan)
              </Text>
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                Mandiri e-money, BCA Flazz, TapCash, BRIZZI, JakCard, KMT
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => setShowGroupCreator((prev) => !prev)}
              style={[
                styles.typeListRow,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>Wallet Group</Text>
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                Combine multiple wallets into one display group
              </Text>
            </Pressable>
          </View>

          {showGroupCreator ? (
            <View
              style={[
                styles.groupBox,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.borderControl,
                  borderRadius: radii.md,
                },
              ]}
            >
              <TextInput
                value={newGroupName}
                onChangeText={setNewGroupName}
                placeholder="Group name (e.g. Daily Banks)"
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderControl,
                    color: tokens.textPrimary,
                    borderRadius: radii.sm,
                  },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleCreateGroup()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.sm },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.onAccent }]}>Create Group</Text>
              </Pressable>
            </View>
          ) : null}

          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            Not a Wallet? Track in Assets
          </Text>
          <View style={styles.rowCardList}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/planning/investments')}
              style={[
                styles.typeListRow,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Crypto, Stocks &amp; ETFs
              </Text>
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                Free spot rate refresh and manual price override
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/planning/investments')}
              style={[
                styles.typeListRow,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Gold, Silver, Mutual Funds &amp; Bonds
              </Text>
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                Included in total workspace Net Worth
              </Text>
            </Pressable>
          </View>
        </>
      ) : (
        <View style={styles.formSection}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Wallet Details</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Wallet name"
            placeholderTextColor={tokens.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderControl,
                color: tokens.textPrimary,
                borderRadius: radii.sm,
              },
            ]}
          />

          <View style={styles.chipRow}>
            {(['cash', 'bank', 'e_wallet', 'credit_card', 'paylater', 'e_money'] as const).map(
              (t) => (
                <Pressable
                  key={t}
                  accessibilityRole="button"
                  onPress={() => {
                    setWalletType(t);
                    setIncludeInTotal(getDefaultIncludeInTotalBalance(t));
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: walletType === t ? tokens.accent : tokens.surface,
                      borderColor: walletType === t ? tokens.accent : tokens.borderControl,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: walletType === t ? tokens.onAccent : tokens.textPrimary,
                      fontWeight: '600',
                      fontSize: 12,
                    }}
                  >
                    {t.replace('_', ' ')}
                  </Text>
                </Pressable>
              ),
            )}
          </View>

          {walletType === 'paylater' ? (
            <View style={styles.chipRow}>
              {PAYLATER_PROVIDER_PRESETS.map((p) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setName(p.label);
                    setInstitutionCode(p.institutionCode);
                    setColorToken(p.colorToken);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: tokens.borderControl,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text style={{ color: tokens.textPrimary, fontSize: 12 }}>{p.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.chipRow}>
            {CURRENCIES.map((c) => (
              <Pressable
                key={c}
                accessibilityRole="button"
                onPress={() => setCurrencyCode(c)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: currencyCode === c ? tokens.accent : tokens.surface,
                    borderColor: currencyCode === c ? tokens.accent : tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text
                  style={{
                    color: currencyCode === c ? tokens.onAccent : tokens.textPrimary,
                    fontSize: 12,
                    fontWeight: '600',
                  }}
                >
                  {c}
                </Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={openingBalanceText}
            onChangeText={setOpeningBalanceText}
            keyboardType="numeric"
            placeholder="Opening balance (minor unit, e.g. 2086188)"
            placeholderTextColor={tokens.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderControl,
                color: tokens.textPrimary,
                borderRadius: radii.sm,
              },
            ]}
          />

          {walletType === 'credit_card' || walletType === 'paylater' ? (
            <>
              <TextInput
                value={creditLimitText}
                onChangeText={setCreditLimitText}
                keyboardType="numeric"
                placeholder="Credit or PayLater limit"
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderControl,
                    color: tokens.textPrimary,
                    borderRadius: radii.sm,
                  },
                ]}
              />
              <TextInput
                value={dueDayText}
                onChangeText={setDueDayText}
                keyboardType="numeric"
                placeholder="Monthly due day (1 to 31 for H-3 reminder)"
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderControl,
                    color: tokens.textPrimary,
                    borderRadius: radii.sm,
                  },
                ]}
              />
            </>
          ) : null}

          {groups.length > 0 ? (
            <View style={styles.chipRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setSelectedGroupId(null)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selectedGroupId === null ? tokens.accent : tokens.surface,
                    borderColor: selectedGroupId === null ? tokens.accent : tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text
                  style={{
                    color: selectedGroupId === null ? tokens.onAccent : tokens.textPrimary,
                    fontSize: 12,
                  }}
                >
                  No Group
                </Text>
              </Pressable>
              {groups.map((g) => (
                <Pressable
                  key={g.id}
                  accessibilityRole="button"
                  onPress={() => setSelectedGroupId(g.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selectedGroupId === g.id ? tokens.accent : tokens.surface,
                      borderColor: selectedGroupId === g.id ? tokens.accent : tokens.borderControl,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selectedGroupId === g.id ? tokens.onAccent : tokens.textPrimary,
                      fontSize: 12,
                    }}
                  >
                    {g.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                Include in total recorded balance
              </Text>
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                Credit cards and PayLater default off so liabilities stay separate.
              </Text>
            </View>
            <Switch value={includeInTotal} onValueChange={setIncludeInTotal} />
          </View>

          {statusError ? (
            <Text style={[styles.helper, { color: tokens.expense }]}>{statusError}</Text>
          ) : null}

          <View style={styles.actionRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setStep(1)}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Back</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleSaveWallet()}
              style={[
                styles.primaryBtn,
                { flex: 1, backgroundColor: tokens.accent, borderRadius: radii.sm },
              ]}
            >
              <Text style={[styles.btnText, { color: tokens.onAccent }]}>Save Wallet</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 48 },
  stepTag: { fontSize: 12, fontWeight: '600' },
  title: { fontSize: 20, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TOUCH_TARGET_GAP_MIN_PX,
  },
  presetTile: {
    width: '31%',
    minHeight: 84,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    gap: 6,
    position: 'relative',
  },
  presetIconBox: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetCode: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  presetLabel: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  autoDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    position: 'absolute',
    bottom: 8,
    right: 8,
  },
  plusSymbol: { fontSize: 22, fontWeight: '600' },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  helper: { fontSize: 12 },
  rowCardList: { gap: spacing.xs },
  typeListRow: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    gap: 2,
  },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  groupBox: { borderWidth: 1, padding: spacing.md, gap: spacing.sm },
  formSection: { gap: spacing.md },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: TOUCH_TARGET_GAP_MIN_PX },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  actionRow: { flexDirection: 'row', gap: TOUCH_TARGET_GAP_MIN_PX },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: { fontSize: 14, fontWeight: '700' },
});
