import {
  buildCashflowForecast,
  calculateFinancialHealthScore,
  DEFAULT_BALANCE_MASK,
  detectLatteFactorAndAnomalies,
  formatMoney,
  getPaydayCycleBounds,
  updateStreakAndNetWorthTier,
} from '@kirafin/core';
import { radii, spacing } from '@kirafin/ui';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useBillsQuery,
  useBudgetsQuery,
  useCategoriesQuery,
  useDebtsQuery,
  useGoalsQuery,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, usePrivacyStore, useSessionStore } from '../../src/stores';

export default function ReportsScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const workspaces = useSessionStore((s) => s.workspaces);
  const userId = useSessionStore((s) => s.user.id);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const gamificationEnabled = usePreferencesStore((s) => s.gamificationEnabled);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const todayDate = new Date().toISOString().slice(0, 10);
  const currentMonthKey = todayDate.slice(0, 7);
  const cycleBounds = getPaydayCycleBounds({
    referenceIsoUtc: new Date().toISOString(),
    paydayDay: activeWs?.paydayDay ?? 1,
  });

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const txQuery = useTransactionsQuery(activeWorkspaceId);
  const catQuery = useCategoriesQuery(activeWorkspaceId);
  const budgetsQuery = useBudgetsQuery(activeWorkspaceId, cycleBounds.cycleKey);
  const billsQuery = useBillsQuery(activeWorkspaceId);
  const goalsQuery = useGoalsQuery(activeWorkspaceId);
  const debtsQuery = useDebtsQuery(activeWorkspaceId);

  const isLoading = walletsQuery.isLoading || txQuery.isLoading;
  const errorObj = walletsQuery.error ?? txQuery.error;

  const wallets = walletsQuery.data ?? [];
  const transactions = txQuery.data ?? [];
  const categories = catQuery.data ?? [];
  const budgets = budgetsQuery.data ?? [];
  const bills = billsQuery.data ?? [];
  const goals = goalsQuery.data ?? [];
  const debts = debtsQuery.data ?? [];

  const liquidMinor = wallets
    .filter((w) => w.type !== 'credit_card')
    .reduce((sum, w) => sum + w.cachedBalanceMinor, 0);

  const forecast = buildCashflowForecast({
    startDate: todayDate,
    endDate: cycleBounds.endDate,
    openingLiquidMinor: liquidMinor,
    historicalTransactions: transactions.map((t) => ({
      type: t.type as 'expense' | 'income' | 'transfer' | 'adjustment',
      baseAmountMinor: t.baseAmountMinor,
      occurredAt: t.occurredAt,
      deletedAt: t.deletedAt,
    })),
    bills: bills.map((b) => ({
      id: b.id,
      name: b.name,
      amountMinor: b.amountMinor,
      billingDay: b.billingDay,
      cadence: b.cadence,
      nextDueDate: b.nextDueDate,
      isActive: b.isActive,
    })),
  });

  const monthIncomeMinor = transactions
    .filter((t) => t.type === 'income' && t.occurredAt.slice(0, 7) === currentMonthKey)
    .reduce((s, t) => s + t.baseAmountMinor, 0);
  const monthExpenseMinor = transactions
    .filter((t) => t.type === 'expense' && t.occurredAt.slice(0, 7) === currentMonthKey)
    .reduce((s, t) => s + t.baseAmountMinor, 0);

  const needsCatIds = new Set(
    categories.filter((c) => c.budgetBucket === 'needs').map((c) => c.id),
  );
  const monthlyNeedsMinor = transactions
    .filter(
      (t) =>
        t.type === 'expense' &&
        t.occurredAt.slice(0, 7) === currentMonthKey &&
        t.categoryId &&
        needsCatIds.has(t.categoryId),
    )
    .reduce((s, t) => s + t.baseAmountMinor, 0);

  const emergencySavedMinor = goals
    .filter((g) => g.isEmergencyFund)
    .reduce((s, g) => s + g.savedMinor, 0);
  const monthlyDebtServiceMinor = debts
    .filter((d) => d.kind === 'debt' && !d.isSettled)
    .reduce((s, d) => s + Math.round(d.remainingMinor / 6), 0);

  const health = calculateFinancialHealthScore({
    monthlyIncomeMinor: monthIncomeMinor,
    monthlyExpenseMinor: monthExpenseMinor,
    budgetsWithSpend: budgets.map((b) => ({
      limitMinor: b.limitMinor,
      spentMinor: transactions
        .filter(
          (t) =>
            t.type === 'expense' &&
            t.occurredAt.slice(0, 10) >= cycleBounds.startDate &&
            (b.categoryId === null || t.categoryId === b.categoryId),
        )
        .reduce((s, t) => s + t.baseAmountMinor, 0),
    })),
    emergencySavedMinor,
    monthlyNeedsMinor,
    monthlyDebtPaymentMinor: monthlyDebtServiceMinor,
  });

  const leaks = detectLatteFactorAndAnomalies({
    referenceMonthKey: currentMonthKey,
    transactions: transactions.map((t) => ({
      id: t.id,
      categoryId: t.categoryId,
      type: t.type as 'expense' | 'income' | 'transfer' | 'adjustment',
      baseAmountMinor: t.baseAmountMinor,
      feeMinor: t.feeMinor,
      merchantName: t.merchantName,
      note: t.note,
      occurredAt: t.occurredAt,
      deletedAt: t.deletedAt,
    })),
  });

  const weekdayExpenseMinor = transactions
    .filter((t) => {
      const day = new Date(t.occurredAt).getUTCDay();
      return t.type === 'expense' && day >= 1 && day <= 5;
    })
    .reduce((s, t) => s + t.baseAmountMinor, 0);
  const weekendExpenseMinor = transactions
    .filter((t) => {
      const day = new Date(t.occurredAt).getUTCDay();
      return t.type === 'expense' && (day === 0 || day === 6);
    })
    .reduce((s, t) => s + t.baseAmountMinor, 0);

  const baseStats = activeWorkspaceId
    ? mobileRepository.getOrInitGamificationStats(activeWorkspaceId, userId)
    : null;
  const streakInfo = updateStreakAndNetWorthTier({
    enabled: gamificationEnabled,
    currentStreakDays: baseStats?.currentStreakDays ?? 0,
    longestStreakDays: baseStats?.longestStreakDays ?? 0,
    lastLoggedDate: baseStats?.lastLoggedDate ?? null,
    todayDate,
    netWorthMinor: liquidMinor,
  });

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <LoadingStateCard label="Calculating cashflow forecast and Financial Health Score..." />
      </View>
    );
  }

  if (errorObj) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <ErrorStateCard
          title="Could not build report"
          cause="Local ledger read failed."
          onRetry={() => void txQuery.refetch()}
        />
      </View>
    );
  }

  const catNameById = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.container}
    >
      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Financial Health Score: {health.totalScore} / 100
        </Text>
        <Text style={[styles.helper, { color: tokens.textSecondary }]}>
          Savings Rate ({health.savingsRateScore}/30) | Budget Adherence (
          {health.budgetAdherenceScore}/25) | Emergency Fund ({health.emergencyFundScore}/25) |
          Debt-to-Income ({health.debtToIncomeScore}/20)
        </Text>
      </View>

      <View
        style={[
          styles.card,
          {
            backgroundColor: tokens.surface,
            borderColor: forecast.firstDeficitDate ? tokens.expense : tokens.borderSubtle,
          },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Projected Balance Through Payday ({cycleBounds.endDate})
        </Text>
        <Text style={[styles.heroAmount, { color: tokens.textPrimary }]}>
          {isBalanceVisible ? formatMoney(forecast.endBalanceMinor, 'IDR') : DEFAULT_BALANCE_MASK}
        </Text>
        <Text style={[styles.helper, { color: tokens.textSecondary }]}>
          Daily variable avg:{' '}
          {isBalanceVisible
            ? formatMoney(forecast.dailyVariableSpendAvgMinor, 'IDR')
            : DEFAULT_BALANCE_MASK}
        </Text>
        {forecast.firstDeficitDate ? (
          <Text style={[styles.helper, { color: tokens.expense }]}>
            Warning: Projected deficit starts on {forecast.firstDeficitDate} (low:{' '}
            {isBalanceVisible
              ? formatMoney(forecast.lowestBalanceMinor, 'IDR')
              : DEFAULT_BALANCE_MASK}
            ).
          </Text>
        ) : (
          <Text style={[styles.helper, { color: tokens.income }]}>
            No projected deficit before payday.
          </Text>
        )}
      </View>

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Latte Factor &amp; 1.5x Category Anomalies
        </Text>
        <Text style={[styles.helper, { color: tokens.textSecondary }]}>
          Small frequent spends ({leaks.smallFrequentCount} entries) + fees:{' '}
          {isBalanceVisible ? formatMoney(leaks.totalLeakMinor, 'IDR') : DEFAULT_BALANCE_MASK}
        </Text>
        <Text style={[styles.helper, { color: tokens.textSecondary }]}>
          Weekday spend:{' '}
          {isBalanceVisible ? formatMoney(weekdayExpenseMinor, 'IDR') : DEFAULT_BALANCE_MASK} |
          Weekend spend:{' '}
          {isBalanceVisible ? formatMoney(weekendExpenseMinor, 'IDR') : DEFAULT_BALANCE_MASK}
        </Text>
        {leaks.anomalies.map((anom) => (
          <Text key={anom.categoryId} style={[styles.helper, { color: tokens.warning }]}>
            Spike in {catNameById.get(anom.categoryId) ?? anom.categoryId}: {anom.spikeRatio}x above
            3-month baseline.
          </Text>
        ))}
      </View>

      {gamificationEnabled ? (
        <View
          style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.accent }]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            Streak &amp; Tier: {streakInfo.netWorthTier}
          </Text>
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            Active streak: {streakInfo.currentStreakDays} days (longest:{' '}
            {streakInfo.longestStreakDays} days)
          </Text>
        </View>
      ) : null}

      {transactions.length === 0 ? (
        <EmptyStateCard
          title="Zero transactions in this workspace"
          cause="Record expenses or income to sharpen forecasts and anomaly baselines."
        />
      ) : null}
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
    gap: spacing.xs,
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
  helper: {
    fontSize: 13,
    lineHeight: 19,
  },
});
