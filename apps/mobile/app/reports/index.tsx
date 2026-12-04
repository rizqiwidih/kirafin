import {
  aggregateExpenseSpend,
  type BudgetBucket,
  buildCashflowForecast,
  calculateFinancialHealthScore,
  detectLatteFactorAndAnomalies,
  formatMoney,
  getLocalDateParts,
  getPaydayCycleBounds,
  type TxType,
  translateCategoryLabel,
  updateStreakAndNetWorthTier,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { Flame, TrendingDown, TrendingUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { ArcGauge, AreaChart, BarChart, ScoreRing } from '../../src/components/v2/Charts';
import { SegmentedControl } from '../../src/components/v2/SegmentedControl';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useBillsQuery,
  useBudgetsQuery,
  useCategoriesQuery,
  useDebtsQuery,
  useGoalsQuery,
  useTransactionSplitsQuery,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

type ReportRange = '1W' | '1M' | '3M' | '1Y' | 'ALL';

const RANGE_OPTIONS: ReadonlyArray<{ readonly value: ReportRange; readonly label: string }> = [
  { value: '1W', label: '1W' },
  { value: '1M', label: '1M' },
  { value: '3M', label: '3M' },
  { value: '1Y', label: '1Y' },
  { value: 'ALL', label: 'ALL' },
];

interface ChartTransaction {
  readonly occurredAt: string;
  readonly type: string;
  readonly baseAmountMinor: number;
  readonly deletedAt?: string | null;
}

function getRangeStartDate(range: ReportRange): string | null {
  if (range === 'ALL') return null;
  const days = range === '1W' ? 7 : range === '1M' ? 30 : range === '3M' ? 90 : 365;
  const start = new Date();
  start.setUTCDate(start.getUTCDate() - days + 1);
  return start.toISOString().slice(0, 10);
}

function buildExpenseSeries(
  transactions: readonly ChartTransaction[],
  range: ReportRange,
  rangeStartDate: string | null,
): number[] {
  const expenses = transactions.filter((tx) => tx.type === 'expense' && !tx.deletedAt);
  if (expenses.length === 0) return [];

  const points = range === '1W' ? 7 : range === '1M' ? 30 : 12;
  const times = expenses.map((tx) => new Date(tx.occurredAt).getTime());
  const start = rangeStartDate ? Date.parse(`${rangeStartDate}T00:00:00Z`) : Math.min(...times);
  const end = rangeStartDate
    ? Date.parse(`${new Date().toISOString().slice(0, 10)}T23:59:59Z`)
    : Math.max(...times);
  const span = Math.max(1, end - start);
  const series = new Array<number>(points).fill(0);

  for (const tx of expenses) {
    const index = Math.max(
      0,
      Math.min(
        points - 1,
        Math.floor(((new Date(tx.occurredAt).getTime() - start) / span) * points),
      ),
    );
    series[index] = (series[index] ?? 0) + tx.baseAmountMinor;
  }

  return series;
}

export default function ReportsScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const workspaces = useSessionStore((s) => s.workspaces);
  const userId = useSessionStore((s) => s.user.id);
  const gamificationEnabled = usePreferencesStore((s) => s.gamificationEnabled);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';
  const [range, setRange] = useState<ReportRange>('1M');

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const todayDate = getLocalDateParts(new Date().toISOString()).isoDate;
  const currentMonthKey = todayDate.slice(0, 7);
  const cycleBounds = getPaydayCycleBounds({
    referenceIsoUtc: new Date().toISOString(),
    paydayDay: activeWs?.paydayDay ?? 1,
    weekendShift: activeWs?.paydayWeekendShift ?? 'none',
  });

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const txQuery = useTransactionsQuery(activeWorkspaceId);
  const splitsQuery = useTransactionSplitsQuery(activeWorkspaceId);
  const catQuery = useCategoriesQuery(activeWorkspaceId);
  const budgetsQuery = useBudgetsQuery(activeWorkspaceId, cycleBounds.cycleKey);
  const billsQuery = useBillsQuery(activeWorkspaceId);
  const goalsQuery = useGoalsQuery(activeWorkspaceId);
  const debtsQuery = useDebtsQuery(activeWorkspaceId);

  const isLoading = walletsQuery.isLoading || txQuery.isLoading;
  const errorObj = walletsQuery.error ?? txQuery.error;

  const wallets = walletsQuery.data ?? [];
  const transactions = txQuery.data ?? [];
  const splits = splitsQuery.data ?? [];
  const categories = catQuery.data ?? [];
  const budgets = budgetsQuery.data ?? [];
  const bills = billsQuery.data ?? [];
  const goals = goalsQuery.data ?? [];
  const debts = debtsQuery.data ?? [];

  const rangeStartDate = getRangeStartDate(range);
  const chartTransactions =
    rangeStartDate === null
      ? transactions
      : transactions.filter((tx) => getLocalDateParts(tx.occurredAt).isoDate >= rangeStartDate);
  const chartExpenseSeries = buildExpenseSeries(chartTransactions, range, rangeStartDate);
  const chartIncomeMinor = chartTransactions
    .filter((tx) => tx.type === 'income' && !tx.deletedAt)
    .reduce((sum, tx) => sum + tx.baseAmountMinor, 0);
  const chartExpenseMinor = chartTransactions
    .filter((tx) => tx.type === 'expense' && !tx.deletedAt)
    .reduce((sum, tx) => sum + tx.baseAmountMinor, 0);
  const chartWidth = Math.max(220, Math.min(520, windowWidth - spacing.md * 4));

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
    .filter(
      (t) =>
        t.type === 'income' &&
        getLocalDateParts(t.occurredAt).isoDate.slice(0, 7) === currentMonthKey,
    )
    .reduce((s, t) => s + t.baseAmountMinor, 0);
  const monthExpenseMinor = transactions
    .filter(
      (t) =>
        t.type === 'expense' &&
        getLocalDateParts(t.occurredAt).isoDate.slice(0, 7) === currentMonthKey,
    )
    .reduce((s, t) => s + t.baseAmountMinor, 0);

  const categoryBucketMap = new Map(
    categories.map((category) => [category.id, category.budgetBucket as BudgetBucket]),
  );
  const monthTxIds = new Set(
    transactions
      .filter((tx) => getLocalDateParts(tx.occurredAt).isoDate.slice(0, 7) === currentMonthKey)
      .map((tx) => tx.id),
  );
  const monthSpend = aggregateExpenseSpend({
    transactions: transactions
      .filter((tx) => getLocalDateParts(tx.occurredAt).isoDate.slice(0, 7) === currentMonthKey)
      .map((tx) => ({
        id: tx.id,
        type: tx.type as TxType,
        categoryId: tx.categoryId,
        baseAmountMinor: tx.baseAmountMinor,
        deletedAt: tx.deletedAt,
      })),
    splits: splits.filter((split) => monthTxIds.has(split.transactionId)),
    bucketByCategory: categoryBucketMap,
  });
  const monthlyNeedsMinor = monthSpend.byBucket.needs;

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
      // Split parents have no category; their children carry the category spend.
      spentMinor: b.categoryId ? (monthSpend.byCategory.get(b.categoryId) ?? 0) : monthExpenseMinor,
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
        <LoadingStateCard
          label={
            isId
              ? 'Menghitung proyeksi arus kas & skor kesehatan keuangan...'
              : 'Calculating cashflow forecast and Financial Health Score...'
          }
        />
      </View>
    );
  }

  if (errorObj) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <ErrorStateCard
          title={isId ? 'Gagal menyusun laporan' : 'Could not build report'}
          cause={isId ? 'Gagal membaca data lokal.' : 'Local ledger read failed.'}
          onRetry={() => void txQuery.refetch()}
        />
      </View>
    );
  }

  const catNameById = new Map(categories.map((c) => [c.id, c.name]));
  const totalCashflowMinor = Math.max(1, monthIncomeMinor + monthExpenseMinor);
  const incomePct = Math.round((monthIncomeMinor / totalCashflowMinor) * 100);
  const expensePct = Math.round((monthExpenseMinor / totalCashflowMinor) * 100);
  const dayMixTotal = Math.max(1, weekdayExpenseMinor + weekendExpenseMinor);
  const weekdayPct = Math.round((weekdayExpenseMinor / dayMixTotal) * 100);
  const weekendPct = Math.round((weekendExpenseMinor / dayMixTotal) * 100);

  const pillars = [
    {
      key: 'savings',
      label: isId ? 'Tingkat Tabungan' : 'Savings Rate',
      score: health.savingsRateScore,
      max: 30,
    },
    {
      key: 'budget',
      label: isId ? 'Kepatuhan Anggaran' : 'Budget Adherence',
      score: health.budgetAdherenceScore,
      max: 25,
    },
    {
      key: 'emergency',
      label: isId ? 'Dana Darurat' : 'Emergency Fund',
      score: health.emergencyFundScore,
      max: 25,
    },
    {
      key: 'debt',
      label: isId ? 'Rasio Utang' : 'Debt-to-Income',
      score: health.debtToIncomeScore,
      max: 20,
    },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={[
        styles.container,
        { paddingBottom: Math.max(spacing.xxl, insets.bottom + 24) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <SegmentedControl options={RANGE_OPTIONS} value={range} onChange={setRange} />

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <View style={styles.splitHeader}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            {isId ? 'Tren Pengeluaran' : 'Spending Trend'}
          </Text>
          <Text style={[styles.badgeText, { color: tokens.textSecondary }]}>{range}</Text>
        </View>

        {chartExpenseSeries.length > 0 ? (
          <AreaChart values={chartExpenseSeries} width={chartWidth} height={96} />
        ) : (
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            {isId ? 'Belum ada pengeluaran pada rentang ini.' : 'No expenses in this range.'}
          </Text>
        )}

        {chartTransactions.length > 0 ? (
          <>
            <View style={styles.splitHeader}>
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                {isId ? 'Pemasukan' : 'Inflow'}: {formatMoney(chartIncomeMinor, 'IDR')}
              </Text>
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                {isId ? 'Pengeluaran' : 'Outflow'}: {formatMoney(chartExpenseMinor, 'IDR')}
              </Text>
            </View>
            <BarChart
              values={[chartIncomeMinor, chartExpenseMinor]}
              width={chartWidth}
              height={72}
            />
          </>
        ) : null}
      </View>

      <View
        style={[
          styles.heroCard,
          { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
        ]}
      >
        <View style={styles.gaugeRow}>
          <View style={styles.gaugeWrap}>
            <ScoreRing score={health.totalScore} size={104} />
            <View style={styles.gaugeCenter}>
              <Text style={[styles.gaugeValue, { color: tokens.textPrimary }]}>
                {health.totalScore}
              </Text>
              <Text style={[styles.gaugeMax, { color: tokens.textSecondary }]}>/100</Text>
            </View>
          </View>

          <View style={styles.heroMeta}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {isId ? 'Skor Kesehatan Finansial' : 'Financial Health Score'}
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {health.totalScore >= 75
                ? isId
                  ? 'Kondisi keuangan sangat sehat di siklus ini.'
                  : 'Strong financial posture this cycle.'
                : health.totalScore >= 45
                  ? isId
                    ? 'Cukup stabil, jaga batas kategori dan dana darurat.'
                    : 'Steady progress. Keep watching category caps and reserves.'
                  : isId
                    ? 'Perlu perhatian: tingkatkan tabungan dan kendalikan pengeluaran.'
                    : 'Needs focus: lift savings rate and trim variable spending.'}
            </Text>
          </View>
        </View>

        <View style={styles.pillarsWrap}>
          {pillars.map((pillar) => {
            const pct = Math.round((pillar.score / pillar.max) * 100);
            return (
              <View key={pillar.key} style={styles.pillarGaugeRow}>
                <View style={styles.pillarMeta}>
                  <Text style={[styles.pillarLabel, { color: tokens.textPrimary }]}>
                    {pillar.label}
                  </Text>
                  <Text style={[styles.pillarScore, { color: tokens.textSecondary }]}>
                    {pillar.score}/{pillar.max}
                  </Text>
                </View>
                <ArcGauge value={pct} size={52} />
              </View>
            );
          })}
        </View>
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
        <View style={styles.splitHeader}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            {isId ? 'Arus Kas & Proyeksi Gajian' : 'Cashflow & Payday Forecast'}
          </Text>
          <Text style={[styles.badgeText, { color: tokens.textSecondary }]}>
            {cycleBounds.endDate}
          </Text>
        </View>

        <View style={styles.cashPairGrid}>
          <View style={[styles.cashBox, { backgroundColor: tokens.surfaceElevated }]}>
            <View style={styles.cashBoxTop}>
              <TrendingUp size={14} color={tokens.income} strokeWidth={2.2} />
              <Text style={[styles.cashLabel, { color: tokens.textSecondary }]}>
                {isId ? 'Pemasukan' : 'Inflow'}
              </Text>
            </View>
            <Text style={[styles.cashNum, { color: tokens.income }]}>
              {formatMoney(monthIncomeMinor, 'IDR')}
            </Text>
          </View>
          <View style={[styles.cashBox, { backgroundColor: tokens.surfaceElevated }]}>
            <View style={styles.cashBoxTop}>
              <TrendingDown size={14} color={tokens.expense} strokeWidth={2.2} />
              <Text style={[styles.cashLabel, { color: tokens.textSecondary }]}>
                {isId ? 'Pengeluaran' : 'Outflow'}
              </Text>
            </View>
            <Text style={[styles.cashNum, { color: tokens.expense }]}>
              {formatMoney(monthExpenseMinor, 'IDR')}
            </Text>
          </View>
        </View>

        <View style={[styles.splitBarWrap, { backgroundColor: tokens.surfaceElevated }]}>
          <View
            style={[
              styles.splitSegment,
              { width: `${incomePct}%`, backgroundColor: tokens.income },
            ]}
          />
          <View
            style={[
              styles.splitSegment,
              { width: `${expensePct}%`, backgroundColor: tokens.expense },
            ]}
          />
        </View>

        <View style={[styles.forecastFooter, { borderTopColor: tokens.borderSubtle }]}>
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            {isId ? 'Proyeksi saldo akhir siklus' : 'Projected cycle end balance'}
          </Text>
          <Text style={[styles.heroAmount, { color: tokens.textPrimary }]}>
            {formatMoney(forecast.endBalanceMinor, 'IDR')}
          </Text>
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            {isId ? 'Rata-rata harian' : 'Daily variable avg'}:{' '}
            {formatMoney(forecast.dailyVariableSpendAvgMinor, 'IDR')}
          </Text>
          {forecast.firstDeficitDate ? (
            <Text style={[styles.helper, { color: tokens.expense }]}>
              {isId
                ? `Peringatan: potensi defisit mulai ${forecast.firstDeficitDate} (terendah ${formatMoney(forecast.lowestBalanceMinor, 'IDR')}).`
                : `Warning: projected deficit starts ${forecast.firstDeficitDate} (low ${formatMoney(forecast.lowestBalanceMinor, 'IDR')}).`}
            </Text>
          ) : (
            <Text style={[styles.helper, { color: tokens.income }]}>
              {isId
                ? 'Proyeksi aman tanpa defisit hingga gajian berikutnya.'
                : 'No projected deficit before next payday.'}
            </Text>
          )}
        </View>
      </View>

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          {isId ? 'Pola Belanja & Kebocoran Kecil' : 'Spending Patterns & Leaks'}
        </Text>

        <View style={styles.pillarRow}>
          <View style={styles.splitHeader}>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {isId ? 'Hari Kerja' : 'Weekday'}: {formatMoney(weekdayExpenseMinor, 'IDR')}
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {isId ? 'Akhir Pekan' : 'Weekend'}: {formatMoney(weekendExpenseMinor, 'IDR')}
            </Text>
          </View>
          <View style={[styles.splitBarWrap, { backgroundColor: tokens.surfaceElevated }]}>
            <View
              style={[
                styles.splitSegment,
                { width: `${weekdayPct}%`, backgroundColor: tokens.accent },
              ]}
            />
            <View
              style={[
                styles.splitSegment,
                { width: `${weekendPct}%`, backgroundColor: tokens.warning },
              ]}
            />
          </View>
        </View>

        <Text style={[styles.helper, { color: tokens.textSecondary }]}>
          {isId
            ? `Latte factor (${leaks.smallFrequentCount} jajan kecil + biaya): ${formatMoney(leaks.totalLeakMinor, 'IDR')}`
            : `Latte factor (${leaks.smallFrequentCount} small spends + fees): ${formatMoney(leaks.totalLeakMinor, 'IDR')}`}
        </Text>

        {leaks.anomalies.map((anom) => (
          <View
            key={anom.categoryId}
            style={[styles.anomalyPill, { backgroundColor: tokens.surfaceElevated }]}
          >
            <Text style={[styles.helper, { color: tokens.warning }]}>
              {isId
                ? `Lonjakan di ${translateCategoryLabel(catNameById.get(anom.categoryId) ?? anom.categoryId, locale)}: ${anom.spikeRatio}x di atas rata-rata 3 bulan.`
                : `Spike in ${translateCategoryLabel(catNameById.get(anom.categoryId) ?? anom.categoryId, locale)}: ${anom.spikeRatio}x above 3-month baseline.`}
            </Text>
          </View>
        ))}
      </View>

      {gamificationEnabled ? (
        <View
          style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.accent }]}
        >
          <View style={styles.cashBoxTop}>
            <Flame size={18} color={tokens.accentText} strokeWidth={2.2} />
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {isId ? 'Streak & Tingkat Kekayaan' : 'Streak & Net Worth Tier'}:{' '}
              {streakInfo.netWorthTier}
            </Text>
          </View>
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            {isId
              ? `Streak aktif: ${streakInfo.currentStreakDays} hari (rekor terpanjang: ${streakInfo.longestStreakDays} hari)`
              : `Active streak: ${streakInfo.currentStreakDays} days (best: ${streakInfo.longestStreakDays} days)`}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/reports/streak')}
            style={styles.streakLink}
          >
            <Text style={[styles.helper, { color: tokens.accentText, fontWeight: '600' }]}>
              {isId ? 'Lihat streak' : 'View streak'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {transactions.length === 0 ? (
        <EmptyStateCard
          title={
            isId ? 'Belum ada transaksi di workspace ini' : 'Zero transactions in this workspace'
          }
          cause={
            isId
              ? 'Catat pemasukan atau pengeluaran untuk mengaktifkan proyeksi & analisis anomali.'
              : 'Record expenses or income to sharpen forecasts and anomaly baselines.'
          }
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
  },
  heroCard: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.md,
  },
  gaugeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  gaugeWrap: {
    width: 104,
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gaugeCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gaugeValue: {
    fontFamily: 'Sora_700Bold',
    fontSize: 24,
    fontVariant: ['tabular-nums'],
  },
  gaugeMax: {
    fontFamily: 'Sora_500Medium',
    fontSize: 11,
  },
  heroMeta: {
    flex: 1,
    gap: 4,
  },
  pillarsWrap: {
    gap: 10,
  },
  pillarRow: {
    gap: 6,
  },
  pillarGaugeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  pillarMeta: {
    flex: 1,
    gap: 4,
  },
  splitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  pillarLabel: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 13,
  },
  pillarScore: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontFamily: 'Sora_700Bold',
    fontSize: 15,
  },
  badgeText: {
    fontFamily: 'Sora_500Medium',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  cashPairGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  cashBox: {
    flex: 1,
    borderRadius: radii.md,
    padding: 12,
    gap: 4,
  },
  cashBoxTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cashLabel: {
    fontFamily: 'Sora_500Medium',
    fontSize: 12,
  },
  cashNum: {
    fontFamily: 'Sora_700Bold',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  splitBarWrap: {
    height: 8,
    borderRadius: 9999,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  splitSegment: {
    height: 8,
  },
  forecastFooter: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 4,
  },
  heroAmount: {
    fontFamily: 'Sora_700Bold',
    fontSize: 26,
    fontVariant: ['tabular-nums'],
  },
  helper: {
    fontFamily: 'Sora_400Regular',
    fontSize: 13,
    lineHeight: 19,
  },
  streakLink: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
  },
  anomalyPill: {
    borderRadius: radii.md,
    padding: 10,
  },
});
