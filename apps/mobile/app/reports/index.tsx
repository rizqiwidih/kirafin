import {
  buildCashflowForecast,
  calculateFinancialHealthScore,
  DEFAULT_BALANCE_MASK,
  detectLatteFactorAndAnomalies,
  formatMoney,
  getPaydayCycleBounds,
  translateCategoryLabel,
  updateStreakAndNetWorthTier,
} from '@kirafin/core';
import { radii, spacing } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { Flame, TrendingDown, TrendingUp } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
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
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const workspaces = useSessionStore((s) => s.workspaces);
  const userId = useSessionStore((s) => s.user.id);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const gamificationEnabled = usePreferencesStore((s) => s.gamificationEnabled);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';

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

  const gaugeRadius = 42;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeStrokeOffset = gaugeCirc * (1 - Math.max(0, Math.min(100, health.totalScore)) / 100);
  const scoreColor =
    health.totalScore >= 75
      ? tokens.income
      : health.totalScore >= 45
        ? tokens.warning
        : tokens.expense;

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
      <View
        style={[
          styles.heroCard,
          { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
        ]}
      >
        <View style={styles.gaugeRow}>
          <View style={styles.gaugeWrap}>
            <Svg width={104} height={104} viewBox="0 0 104 104">
              <Circle
                cx={52}
                cy={52}
                r={gaugeRadius}
                stroke={tokens.surfaceElevated}
                strokeWidth={10}
                fill="none"
              />
              <Circle
                cx={52}
                cy={52}
                r={gaugeRadius}
                stroke={scoreColor}
                strokeWidth={10}
                strokeDasharray={`${gaugeCirc} ${gaugeCirc}`}
                strokeDashoffset={gaugeStrokeOffset}
                strokeLinecap="round"
                rotation={-90}
                origin="52, 52"
                fill="none"
              />
            </Svg>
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
              <View key={pillar.key} style={styles.pillarRow}>
                <View style={styles.splitHeader}>
                  <Text style={[styles.pillarLabel, { color: tokens.textPrimary }]}>
                    {pillar.label}
                  </Text>
                  <Text style={[styles.pillarScore, { color: tokens.textSecondary }]}>
                    {pillar.score}/{pillar.max}
                  </Text>
                </View>
                <View style={[styles.track, { backgroundColor: tokens.surfaceElevated }]}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${Math.min(100, pct)}%`, backgroundColor: scoreColor },
                    ]}
                  />
                </View>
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
              {isBalanceVisible ? formatMoney(monthIncomeMinor, 'IDR') : DEFAULT_BALANCE_MASK}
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
              {isBalanceVisible ? formatMoney(monthExpenseMinor, 'IDR') : DEFAULT_BALANCE_MASK}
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
            {isBalanceVisible ? formatMoney(forecast.endBalanceMinor, 'IDR') : DEFAULT_BALANCE_MASK}
          </Text>
          <Text style={[styles.helper, { color: tokens.textSecondary }]}>
            {isId ? 'Rata-rata harian' : 'Daily variable avg'}:{' '}
            {isBalanceVisible
              ? formatMoney(forecast.dailyVariableSpendAvgMinor, 'IDR')
              : DEFAULT_BALANCE_MASK}
          </Text>
          {forecast.firstDeficitDate ? (
            <Text style={[styles.helper, { color: tokens.expense }]}>
              {isId
                ? `Peringatan: potensi defisit mulai ${forecast.firstDeficitDate} (terendah ${isBalanceVisible ? formatMoney(forecast.lowestBalanceMinor, 'IDR') : DEFAULT_BALANCE_MASK}).`
                : `Warning: projected deficit starts ${forecast.firstDeficitDate} (low ${isBalanceVisible ? formatMoney(forecast.lowestBalanceMinor, 'IDR') : DEFAULT_BALANCE_MASK}).`}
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
              {isId ? 'Hari Kerja' : 'Weekday'}:{' '}
              {isBalanceVisible ? formatMoney(weekdayExpenseMinor, 'IDR') : DEFAULT_BALANCE_MASK}
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {isId ? 'Akhir Pekan' : 'Weekend'}:{' '}
              {isBalanceVisible ? formatMoney(weekendExpenseMinor, 'IDR') : DEFAULT_BALANCE_MASK}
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
            ? `Latte factor (${leaks.smallFrequentCount} jajan kecil + biaya): ${isBalanceVisible ? formatMoney(leaks.totalLeakMinor, 'IDR') : DEFAULT_BALANCE_MASK}`
            : `Latte factor (${leaks.smallFrequentCount} small spends + fees): ${isBalanceVisible ? formatMoney(leaks.totalLeakMinor, 'IDR') : DEFAULT_BALANCE_MASK}`}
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
          <Text
            accessibilityRole="button"
            onPress={() => router.push('/reports/streak')}
            style={[styles.helper, { color: tokens.accentText, fontWeight: '600' }]}
          >
            {isId ? 'Lihat streak' : 'View streak'}
          </Text>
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
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 24,
    fontVariant: ['tabular-nums'],
  },
  gaugeMax: {
    fontFamily: 'SpaceGrotesk_500Medium',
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
  splitHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  pillarLabel: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 13,
  },
  pillarScore: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 7,
    borderRadius: 9999,
    overflow: 'hidden',
  },
  fill: {
    height: 7,
    borderRadius: 9999,
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 15,
  },
  badgeText: {
    fontFamily: 'SpaceGrotesk_500Medium',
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
    fontFamily: 'SpaceGrotesk_500Medium',
    fontSize: 12,
  },
  cashNum: {
    fontFamily: 'SpaceGrotesk_700Bold',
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
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 26,
    fontVariant: ['tabular-nums'],
  },
  helper: {
    fontFamily: 'SpaceGrotesk_400Regular',
    fontSize: 13,
    lineHeight: 19,
  },
  anomalyPill: {
    borderRadius: radii.md,
    padding: 10,
  },
});
