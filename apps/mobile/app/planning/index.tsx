import {
  calculateDynamicEmergencyFundTarget,
  DEFAULT_BALANCE_MASK,
  evaluateBillPriceHikesAndReminders,
  formatMoney,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useBillsQuery,
  useCategoriesQuery,
  useDebtsQuery,
  useGoalsQuery,
  useInvalidateWorkspace,
  usePocketsQuery,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, usePrivacyStore, useSessionStore } from '../../src/stores';

export default function PlanningScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const gamificationEnabled = usePreferencesStore((s) => s.gamificationEnabled);
  const setGamificationEnabled = usePreferencesStore((s) => s.setGamificationEnabled);
  const invalidate = useInvalidateWorkspace();

  const [tab, setTab] = useState<'goals' | 'debts' | 'bills' | 'pockets'>('goals');
  const [efMonths, setEfMonths] = useState<3 | 6 | 12>(6);

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const txQuery = useTransactionsQuery(activeWorkspaceId);
  const catQuery = useCategoriesQuery(activeWorkspaceId);
  const goalsQuery = useGoalsQuery(activeWorkspaceId);
  const debtsQuery = useDebtsQuery(activeWorkspaceId);
  const billsQuery = useBillsQuery(activeWorkspaceId);
  const pocketsQuery = usePocketsQuery(activeWorkspaceId);

  const wallets = walletsQuery.data ?? [];
  const transactions = txQuery.data ?? [];
  const categories = catQuery.data ?? [];
  const goals = goalsQuery.data ?? [];
  const debts = debtsQuery.data ?? [];
  const bills = billsQuery.data ?? [];
  const pockets = pocketsQuery.data ?? [];

  const [goalName, setGoalName] = useState('');
  const [goalTargetText, setGoalTargetText] = useState('10000000');

  const [debtPerson, setDebtPerson] = useState('');
  const [debtAmountText, setDebtAmountText] = useState('250000');
  const [debtKind, setDebtKind] = useState<'debt' | 'receivable'>('receivable');

  const [billName, setBillName] = useState('');
  const [billAmountText, setBillAmountText] = useState('150000');
  const [billDueDate, setBillDueDate] = useState(new Date().toISOString().slice(0, 10));

  const [pocketName, setPocketName] = useState('Zakat 2.5%');
  const [pocketKind, setPocketKind] = useState<'zakat' | 'charity' | 'tax'>('zakat');
  const [pocketBpsText, setPocketBpsText] = useState('250');

  const emergencySavedMinor = goals
    .filter((g) => g.isEmergencyFund)
    .reduce((s, g) => s + g.savedMinor, 0);

  const efRecommendation = calculateDynamicEmergencyFundTarget({
    transactions: transactions.map((t) => ({
      categoryId: t.categoryId,
      type: t.type as 'expense' | 'income' | 'transfer' | 'adjustment',
      baseAmountMinor: t.baseAmountMinor,
      occurredAt: t.occurredAt,
      deletedAt: t.deletedAt,
    })),
    categories: categories.map((c) => ({
      id: c.id,
      budgetBucket: c.budgetBucket as 'needs' | 'wants' | 'savings' | 'none',
    })),
    monthsMultiplier: efMonths,
    currentSavedMinor: emergencySavedMinor,
    referenceMonthKey: new Date().toISOString().slice(0, 7),
  });

  const billAlerts = evaluateBillPriceHikesAndReminders(
    bills.map((b) => ({
      id: b.id,
      name: b.name,
      amountMinor: b.amountMinor,
      previousAmountMinor: b.previousAmountMinor,
      nextDueDate: b.nextDueDate,
      remindDaysBefore: b.remindDaysBefore,
      isActive: b.isActive,
    })),
    new Date().toISOString().slice(0, 10),
  );

  async function handleSaveGoal() {
    if (!activeWorkspaceId || !goalName.trim()) return;
    const targetMinor = Number.parseInt(goalTargetText.replace(/[^0-9]/g, ''), 10);
    if (!targetMinor || targetMinor <= 0) return;
    mobileRepository.upsertGoalWithOutbox({
      workspaceId: activeWorkspaceId,
      name: goalName,
      targetMinor,
      savedMinor: 0,
      isEmergencyFund:
        goalName.toLowerCase().includes('emergency') || goalName.toLowerCase().includes('darurat'),
    });
    setGoalName('');
    await invalidate(activeWorkspaceId);
  }

  async function handleAddDebt() {
    if (!activeWorkspaceId || !debtPerson.trim()) return;
    const principalMinor = Number.parseInt(debtAmountText.replace(/[^0-9]/g, ''), 10);
    if (!principalMinor || principalMinor <= 0) return;
    mobileRepository.createDebtWithOutbox({
      workspaceId: activeWorkspaceId,
      kind: debtKind,
      personName: debtPerson,
      principalMinor,
    });
    setDebtPerson('');
    await invalidate(activeWorkspaceId);
  }

  async function handlePartialRepay(debtId: string, remainingMinor: number) {
    if (!activeWorkspaceId || !wallets[0]) return;
    const stepMinor = Math.min(remainingMinor, Math.max(1, Math.round(remainingMinor / 2)));
    mobileRepository.recordPartialDebtRepaymentWithOutbox({
      workspaceId: activeWorkspaceId,
      debtId,
      walletId: wallets[0].id,
      amountMinor: stepMinor,
    });
    await invalidate(activeWorkspaceId);
  }

  async function handleAddBill() {
    if (!activeWorkspaceId || !billName.trim()) return;
    const amountMinor = Number.parseInt(billAmountText.replace(/[^0-9]/g, ''), 10);
    if (!amountMinor || amountMinor <= 0) return;
    mobileRepository.upsertBillWithOutbox({
      workspaceId: activeWorkspaceId,
      name: billName,
      amountMinor,
      billingDay: Number.parseInt(billDueDate.slice(8, 10), 10) || 1,
      nextDueDate: billDueDate,
    });
    setBillName('');
    await invalidate(activeWorkspaceId);
  }

  async function handleAddPocket() {
    if (!activeWorkspaceId || !pocketName.trim()) return;
    const bps = Number.parseInt(pocketBpsText.replace(/[^0-9]/g, ''), 10);
    if (Number.isNaN(bps) || bps <= 0) return;
    mobileRepository.upsertAllocationPocketWithOutbox({
      workspaceId: activeWorkspaceId,
      kind: pocketKind,
      name: pocketName,
      percentageBps: bps,
    });
    await invalidate(activeWorkspaceId);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.container}
    >
      <View style={styles.chipRow}>
        {(
          [
            { id: 'goals', label: 'Goals & EF' },
            { id: 'debts', label: 'Debts' },
            { id: 'bills', label: 'Bills' },
            { id: 'pockets', label: 'Zakat / Pockets' },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => setTab(item.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? tokens.accent : tokens.surface,
                  borderColor: active ? tokens.accent : tokens.borderControl,
                },
              ]}
            >
              <Text
                style={[styles.btnText, { color: active ? tokens.onAccent : tokens.textPrimary }]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'goals' ? (
        <>
          <View
            style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.accent }]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              Dynamic Emergency Fund ({efMonths}x Needs)
            </Text>
            <Text style={[styles.heroAmount, { color: tokens.textPrimary }]}>
              {isBalanceVisible
                ? formatMoney(efRecommendation.recommendedTargetMinor, 'IDR')
                : DEFAULT_BALANCE_MASK}
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              Observed {efRecommendation.monthsObserved} month(s) of Needs | Progress:{' '}
              {efRecommendation.progressPct}%
            </Text>
            <View style={styles.chipRow}>
              {([3, 6, 12] as const).map((m) => (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  onPress={() => setEfMonths(m)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: efMonths === m ? tokens.accent : tokens.surfaceElevated,
                      borderColor: tokens.borderControl,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.btnText,
                      { color: efMonths === m ? tokens.onAccent : tokens.textPrimary },
                    ]}
                  >
                    {m}x
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Add Goal</Text>
            <TextInput
              value={goalName}
              onChangeText={setGoalName}
              placeholder="Goal Name (e.g. Emergency Fund)"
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
              value={goalTargetText}
              onChangeText={setGoalTargetText}
              keyboardType="number-pad"
              placeholder="Target (IDR)"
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
              onPress={() => void handleSaveGoal()}
              style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
            >
              <Text style={[styles.btnText, { color: tokens.onAccent }]}>Save Goal</Text>
            </Pressable>
            {goals.map((g) => (
              <Text key={g.id} style={[styles.helper, { color: tokens.textSecondary }]}>
                {g.name}:{' '}
                {isBalanceVisible ? formatMoney(g.savedMinor, 'IDR') : DEFAULT_BALANCE_MASK} /{' '}
                {isBalanceVisible ? formatMoney(g.targetMinor, 'IDR') : DEFAULT_BALANCE_MASK}
              </Text>
            ))}
          </View>
        </>
      ) : null}

      {tab === 'debts' ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            Debts &amp; Receivables
          </Text>
          <View style={styles.chipRow}>
            {(['receivable', 'debt'] as const).map((k) => (
              <Pressable
                key={k}
                accessibilityRole="button"
                onPress={() => setDebtKind(k)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: debtKind === k ? tokens.accent : tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.btnText,
                    { color: debtKind === k ? tokens.onAccent : tokens.textPrimary },
                  ]}
                >
                  {k === 'receivable' ? 'Owed to Me' : 'I Owe'}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={debtPerson}
            onChangeText={setDebtPerson}
            placeholder="Person name"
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
            value={debtAmountText}
            onChangeText={setDebtAmountText}
            keyboardType="number-pad"
            placeholder="Principal (IDR)"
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
            onPress={() => void handleAddDebt()}
            style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>Add Record</Text>
          </Pressable>
          {debts.map((d) => (
            <View
              key={d.id}
              style={[
                styles.rowBetween,
                { borderTopWidth: 1, borderColor: tokens.borderSubtle, paddingTop: 8 },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
                  {d.personName} ({d.kind})
                </Text>
                <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                  Remaining:{' '}
                  {isBalanceVisible ? formatMoney(d.remainingMinor, 'IDR') : DEFAULT_BALANCE_MASK}
                </Text>
              </View>
              {!d.isSettled ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handlePartialRepay(d.id, d.remainingMinor)}
                  style={[
                    styles.chip,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
                  ]}
                >
                  <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Pay Partial</Text>
                </Pressable>
              ) : (
                <Text style={[styles.btnText, { color: tokens.income }]}>Settled</Text>
              )}
            </View>
          ))}
        </View>
      ) : null}

      {tab === 'bills' ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            Bills &amp; Subscriptions
          </Text>
          <TextInput
            value={billName}
            onChangeText={setBillName}
            placeholder="Bill Name (e.g. Wi-Fi Fiber)"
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
            value={billAmountText}
            onChangeText={setBillAmountText}
            keyboardType="number-pad"
            placeholder="Monthly amount (IDR)"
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
            value={billDueDate}
            onChangeText={setBillDueDate}
            placeholder="Next due date (YYYY-MM-DD)"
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
            onPress={() => void handleAddBill()}
            style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>Add Subscription</Text>
          </Pressable>
          {billAlerts.map((alert) => (
            <Text key={alert.billId} style={[styles.helper, { color: tokens.textSecondary }]}>
              {alert.name} | Due in {alert.daysUntilDue}d
              {alert.hasPriceHike
                ? ` | Price hike +${formatMoney(alert.priceHikeDeltaMinor, 'IDR')}`
                : ''}
              {alert.shouldNotifyToday ? ' | Reminder Due Today' : ''}
            </Text>
          ))}
        </View>
      ) : null}

      {tab === 'pockets' ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            Allocation Pockets (Zakat / Charity / Tax)
          </Text>
          <View style={styles.chipRow}>
            {(['zakat', 'charity', 'tax'] as const).map((k) => (
              <Pressable
                key={k}
                accessibilityRole="button"
                onPress={() => {
                  setPocketKind(k);
                  setPocketName(
                    k === 'zakat' ? 'Zakat 2.5%' : k === 'charity' ? 'Charity' : 'Tax Reserve',
                  );
                  setPocketBpsText(k === 'zakat' ? '250' : k === 'charity' ? '500' : '1000');
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: pocketKind === k ? tokens.accent : tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.btnText,
                    { color: pocketKind === k ? tokens.onAccent : tokens.textPrimary },
                  ]}
                >
                  {k}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={pocketName}
            onChangeText={setPocketName}
            placeholder="Pocket name"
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
            value={pocketBpsText}
            onChangeText={setPocketBpsText}
            keyboardType="number-pad"
            placeholder="Percentage bps (250 = 2.5%)"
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
            onPress={() => void handleAddPocket()}
            style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>Save Pocket</Text>
          </Pressable>
          {pockets.map((p) => (
            <Text key={p.id} style={[styles.helper, { color: tokens.textSecondary }]}>
              {p.name} ({(p.percentageBps / 100).toFixed(2)}% on income):{' '}
              {isBalanceVisible ? formatMoney(p.accumulatedMinor, 'IDR') : DEFAULT_BALANCE_MASK}
            </Text>
          ))}
        </View>
      ) : null}

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <View style={styles.rowBetween}>
          <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
            Enable Streak &amp; Net Worth Gamification
          </Text>
          <Switch value={gamificationEnabled} onValueChange={setGamificationEnabled} />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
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
    fontSize: 15,
    fontWeight: '700',
  },
  heroAmount: {
    fontSize: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  bodyText: {
    fontSize: 14,
    fontWeight: '600',
  },
  helper: {
    fontSize: 12,
    lineHeight: 18,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
