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
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Flame,
  TrendingDown,
  TrendingUp,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DockableWhiteSheet } from '../../src/components/DockableWhiteSheet';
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
  useInvalidateWorkspace,
  useMonthlyEvaluationNoteQuery,
  useTransactionSplitsQuery,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

type ReportRange = '1W' | '1M' | '3M' | '1Y' | 'ALL';
type ReportTab = 'summary' | 'categories' | 'trend' | 'budget' | 'calendar';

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
  const invalidate = useInvalidateWorkspace();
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
  const [tab, setTab] = useState<ReportTab>('summary');
  const [noteDraft, setNoteDraft] = useState('');
  const [monthOffset, setMonthOffset] = useState(0);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const currencyCode = activeWs?.baseCurrency ?? 'IDR';
  const todayDate = getLocalDateParts(new Date().toISOString()).isoDate;
  const monthReference = new Date();
  monthReference.setDate(1);
  monthReference.setMonth(monthReference.getMonth() + monthOffset);
  const currentMonthKey = getLocalDateParts(monthReference.toISOString()).isoDate.slice(0, 7);
  const monthLabel = new Intl.DateTimeFormat(isId ? 'id-ID' : 'en-US', {
    month: 'long',
    year: 'numeric',
  }).format(monthReference);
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
  const noteQuery = useMonthlyEvaluationNoteQuery(activeWorkspaceId, currentMonthKey);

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

  useEffect(() => {
    setNoteDraft(noteQuery.data?.note ?? '');
  }, [noteQuery.data?.note]);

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

  async function handleSaveNote() {
    if (!activeWorkspaceId) return;
    mobileRepository.saveMonthlyEvaluationNote({
      workspaceId: activeWorkspaceId,
      monthKey: currentMonthKey,
      note: noteDraft.trim(),
    });
    await invalidate(activeWorkspaceId);
  }

  const reportTabs: ReadonlyArray<{ readonly key: ReportTab; readonly label: string }> = [
    { key: 'summary', label: isId ? 'Ringkasan' : 'Summary' },
    { key: 'categories', label: isId ? 'Kategori' : 'Categories' },
    { key: 'trend', label: isId ? 'Tren' : 'Trend' },
    { key: 'budget', label: isId ? 'Anggaran' : 'Budget' },
    { key: 'calendar', label: isId ? 'Kalender' : 'Calendar' },
  ];

  const categorySpendRows = Array.from(monthSpend.byCategory.entries())
    .map(([categoryId, amountMinor]) => ({
      categoryId,
      name: catNameById.get(categoryId) ?? categoryId,
      amountMinor,
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);

  const calendarYear = Number.parseInt(currentMonthKey.slice(0, 4), 10);
  const calendarMonth = Number.parseInt(currentMonthKey.slice(5, 7), 10);
  const calendarDays = new Date(calendarYear, calendarMonth, 0).getDate();
  const calendarFirstWeekday = new Date(calendarYear, calendarMonth - 1, 1).getDay();
  const calendarDailyExpense = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.deletedAt) continue;
    const day = getLocalDateParts(tx.occurredAt).isoDate;
    if (day.slice(0, 7) !== currentMonthKey) continue;
    calendarDailyExpense.set(day, (calendarDailyExpense.get(day) ?? 0) + tx.baseAmountMinor);
  }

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
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: tokens.bg }}
        contentContainerStyle={[
          styles.container,
          { paddingBottom: Math.max(380, insets.bottom + 340) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.reportHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isId ? 'Kembali' : 'Back'}
            onPress={() => router.back()}
            style={[
              styles.backBtn,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <ArrowLeft size={18} color={tokens.textPrimary} strokeWidth={2} />
          </Pressable>
          <Text style={[styles.reportTitle, { color: tokens.textPrimary }]}>
            {isId ? 'Laporan' : 'Reports'}
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {reportTabs.map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(item.key)}
                style={[
                  styles.tabChip,
                  {
                    borderBottomColor: active ? tokens.accent : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.tabChipText,
                    { color: active ? tokens.textPrimary : tokens.textMuted },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <SegmentedControl options={RANGE_OPTIONS} value={range} onChange={setRange} />

        <View style={styles.monthNav}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setMonthOffset((value) => value - 1)}
            style={[
              styles.monthArrow,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <ChevronLeft size={18} color={tokens.textPrimary} strokeWidth={2} />
          </Pressable>
          <Text style={[styles.monthLabel, { color: tokens.textPrimary }]}>{monthLabel}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setMonthOffset((value) => value + 1)}
            style={[
              styles.monthArrow,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <ChevronRight size={18} color={tokens.textPrimary} strokeWidth={2} />
          </Pressable>
        </View>

        <View
          style={[
            styles.cashflowHero,
            { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
          ]}
        >
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            {isId ? 'Arus bersih' : 'Net cash flow'} · {monthLabel}
          </Text>
          <Text
            style={[
              styles.cashflowValue,
              { color: monthIncomeMinor >= monthExpenseMinor ? tokens.income : tokens.expense },
            ]}
          >
            {monthIncomeMinor >= monthExpenseMinor ? '+' : '-'}
            {formatMoney(Math.abs(monthIncomeMinor - monthExpenseMinor), currencyCode)}
          </Text>
        </View>

        {tab === 'summary' || tab === 'trend' ? (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
              ]}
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
              style={[
                styles.card,
                { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
              ]}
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
                style={[
                  styles.card,
                  { backgroundColor: tokens.surface, borderColor: tokens.accent },
                ]}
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
                  isId
                    ? 'Belum ada transaksi di workspace ini'
                    : 'Zero transactions in this workspace'
                }
                cause={
                  isId
                    ? 'Catat pemasukan atau pengeluaran untuk mengaktifkan proyeksi & analisis anomali.'
                    : 'Record expenses or income to sharpen forecasts and anomaly baselines.'
                }
              />
            ) : null}
          </>
        ) : null}

        {tab === 'categories' ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {isId ? 'Pengeluaran per Kategori' : 'Spending by Category'} · {currentMonthKey}
            </Text>
            {categorySpendRows.length === 0 ? (
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                {isId ? 'Belum ada pengeluaran bulan ini.' : 'No spending this month.'}
              </Text>
            ) : (
              categorySpendRows.map((row) => (
                <View key={row.categoryId} style={styles.categoryRow}>
                  <Text
                    style={[styles.categoryName, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {translateCategoryLabel(row.name, locale)}
                  </Text>
                  <Text style={[styles.categoryAmount, { color: tokens.textPrimary }]}>
                    {formatMoney(row.amountMinor, currencyCode)}
                  </Text>
                </View>
              ))
            )}
          </View>
        ) : null}

        {tab === 'budget' ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {isId ? 'Anggaran Kategori' : 'Category Budgets'}
            </Text>
            {budgets.length === 0 ? (
              <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                {isId ? 'Belum ada anggaran untuk siklus ini.' : 'No budget for this cycle.'}
              </Text>
            ) : (
              budgets.map((budget) => {
                const spent = budget.categoryId
                  ? (monthSpend.byCategory.get(budget.categoryId) ?? 0)
                  : 0;
                const pct =
                  budget.limitMinor > 0
                    ? Math.min(100, Math.round((spent / budget.limitMinor) * 100))
                    : 0;
                return (
                  <View key={budget.id} style={styles.budgetRow}>
                    <View style={styles.budgetMeta}>
                      <Text style={[styles.categoryName, { color: tokens.textPrimary }]}>
                        {budget.categoryId
                          ? translateCategoryLabel(
                              catNameById.get(budget.categoryId) ?? budget.categoryId,
                              locale,
                            )
                          : isId
                            ? 'Semua pengeluaran'
                            : 'All expenses'}
                      </Text>
                      <Text style={[styles.helper, { color: tokens.textSecondary }]}>
                        {formatMoney(spent, currencyCode)} /{' '}
                        {formatMoney(budget.limitMinor, currencyCode)}
                      </Text>
                    </View>
                    <View style={[styles.budgetTrack, { backgroundColor: tokens.surfaceElevated }]}>
                      <View
                        style={[
                          styles.budgetFill,
                          {
                            width: `${pct}%`,
                            backgroundColor: pct >= 80 ? tokens.warning : tokens.accent,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(tabs)/budget')}
              style={[
                styles.noteSaveBtn,
                { backgroundColor: tokens.surfaceElevated, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.noteSaveText, { color: tokens.textPrimary }]}>
                {isId ? 'Buka Budget' : 'Open Budget'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {tab === 'calendar' ? (
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {isId ? 'Kalender Pengeluaran' : 'Spending Calendar'} · {currentMonthKey}
            </Text>
            <View style={styles.calendarGrid}>
              {Array.from({ length: calendarFirstWeekday }, (_, n) => n + 1).map((slot) => (
                <View key={`blank-slot-${slot}`} style={styles.calendarCell} />
              ))}
              {Array.from({ length: calendarDays }).map((_, idx) => {
                const dayNum = idx + 1;
                const dayKey = `${currentMonthKey}-${String(dayNum).padStart(2, '0')}`;
                const amount = calendarDailyExpense.get(dayKey) ?? 0;
                return (
                  <View
                    key={dayKey}
                    style={[
                      styles.calendarCell,
                      { backgroundColor: amount > 0 ? tokens.surfaceElevated : 'transparent' },
                    ]}
                  >
                    <Text style={[styles.calendarDay, { color: tokens.textSecondary }]}>
                      {dayNum}
                    </Text>
                    {amount > 0 ? (
                      <Text style={[styles.calendarAmount, { color: tokens.expense }]}>
                        {formatMoney(amount, currencyCode)}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.floatingReportSheet, { bottom: Math.max(12, insets.bottom + 8) }]}>
        <DockableWhiteSheet title={`${isId ? 'Ringkasan' : 'Summary'} ${monthLabel}`}>
          <View style={styles.summarySheetRow}>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {isId ? 'Pemasukan' : 'Income'}
            </Text>
            <Text style={[styles.summarySheetValue, { color: tokens.income }]}>
              +{formatMoney(monthIncomeMinor, currencyCode)}
            </Text>
          </View>
          <View style={styles.summarySheetRow}>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {isId ? 'Pengeluaran' : 'Expense'}
            </Text>
            <Text style={[styles.summarySheetValue, { color: tokens.expense }]}>
              {formatMoney(monthExpenseMinor, currencyCode)}
            </Text>
          </View>
          <View style={styles.summarySheetRow}>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {isId ? 'Kesehatan finansial' : 'Financial health'}
            </Text>
            <Text style={[styles.summarySheetValue, { color: tokens.textPrimary }]}>
              {health.totalScore}/100
            </Text>
          </View>
          <View
            style={[
              styles.card,
              { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {isId ? 'Catatan Evaluasi' : 'Evaluation Note'} · {currentMonthKey}
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {isId
                ? 'Catat kejadian yang menjelaskan angka bulan ini.'
                : 'Record events that explain this month numbers.'}
            </Text>
            <TextInput
              value={noteDraft}
              onChangeText={setNoteDraft}
              multiline
              placeholder={
                isId
                  ? 'Contoh: bulan ini Idul Fitri, pengeluaran hadiah jadi tinggi.'
                  : 'Example: Eid this month, so gifts lifted spending.'
              }
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.noteInput,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.borderSubtle,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleSaveNote()}
              style={[
                styles.noteSaveBtn,
                { backgroundColor: tokens.accent, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.noteSaveText, { color: tokens.onAccent }]}>
                {isId ? 'Simpan Catatan' : 'Save Note'}
              </Text>
            </Pressable>
          </View>
        </DockableWhiteSheet>
      </View>
    </>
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
  reportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportTitleRow: { paddingHorizontal: spacing.xs },
  reportTitle: { fontFamily: 'Sora_700Bold', fontSize: 26, letterSpacing: -0.5 },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthArrow: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: { fontFamily: 'Sora_700Bold', fontSize: 16 },
  cashflowHero: { borderWidth: 1, borderRadius: radii.card, padding: spacing.md, gap: 4 },
  cashflowValue: { fontFamily: 'Sora_700Bold', fontSize: 30, fontVariant: ['tabular-nums'] },
  floatingReportSheet: { position: 'absolute', left: 0, right: 0 },
  summarySheetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 28,
  },
  summarySheetValue: { fontFamily: 'Sora_700Bold', fontSize: 14, fontVariant: ['tabular-nums'] },
  tabsRow: { gap: spacing.md, paddingHorizontal: spacing.xs },
  tabChip: { paddingVertical: 8, borderBottomWidth: 2 },
  tabChipText: { fontFamily: 'Sora_600SemiBold', fontSize: 13 },
  noteInput: {
    minHeight: 96,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    fontFamily: 'Sora_400Regular',
    fontSize: 13,
    textAlignVertical: 'top',
  },
  noteSaveBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  noteSaveText: { fontFamily: 'Sora_700Bold', fontSize: 13 },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 6,
  },
  categoryName: { flex: 1, fontFamily: 'Sora_600SemiBold', fontSize: 13 },
  categoryAmount: { fontFamily: 'Sora_700Bold', fontSize: 13, fontVariant: ['tabular-nums'] },
  budgetRow: { gap: 4, paddingVertical: 6 },
  budgetMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  budgetTrack: { height: 6, borderRadius: 9999, overflow: 'hidden' },
  budgetFill: { height: 6 },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  calendarCell: {
    width: '13.2%',
    minHeight: 48,
    borderRadius: radii.sm,
    padding: 4,
    gap: 2,
  },
  calendarDay: { fontFamily: 'Sora_600SemiBold', fontSize: 11 },
  calendarAmount: { fontFamily: 'Sora_500Medium', fontSize: 8 },
});
