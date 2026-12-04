import { describe, expect, it } from 'vitest';
import {
  buildCashflowForecast,
  calculateDynamicEmergencyFundTarget,
  calculateFinancialHealthScore,
  computeIncomePocketAllocations,
  detectLatteFactorAndAnomalies,
  evaluateBillPriceHikesAndReminders,
  evaluateInvestmentPortfolio,
  updateStreakAndNetWorthTier,
} from '../src';

describe('@kirafin/core analytics, forecasting, goals, pockets, and portfolio', () => {
  it('projects cashflow curve through payday, flags first deficit date, and handles zero history', () => {
    const emptyForecast = buildCashflowForecast({
      startDate: '2026-12-03',
      endDate: '2026-12-10',
      openingLiquidMinor: 500_000,
      historicalTransactions: [],
    });
    expect(emptyForecast.firstDeficitDate).toBeNull();
    expect(emptyForecast.endBalanceMinor).toBe(500_000);

    const deficitForecast = buildCashflowForecast({
      startDate: '2026-12-03',
      endDate: '2026-12-10',
      openingLiquidMinor: 300_000,
      historicalTransactions: [],
      bills: [
        {
          id: 'b-1',
          name: 'Internet',
          amountMinor: 450_000,
          billingDay: 5,
          cadence: 'monthly',
          nextDueDate: '2026-12-05',
          isActive: true,
        },
      ],
    });
    expect(deficitForecast.firstDeficitDate).toBe('2026-12-05');
    expect(deficitForecast.lowestBalanceMinor).toBe(-150_000);
  });

  it('starts at day 0 and folds day-31 schedules onto the last day of short months', () => {
    const forecast = buildCashflowForecast({
      startDate: '2026-02-27',
      endDate: '2026-03-02',
      openingLiquidMinor: 1_000_000,
      historicalTransactions: [],
      recurringRules: [
        {
          id: 'r-1',
          type: 'expense',
          title: 'Statement fee',
          amountMinor: 100_000,
          cadence: 'monthly',
          nextRunDate: '2026-01-31',
          isActive: true,
        },
      ],
      bills: [
        {
          id: 'b-1',
          name: 'Rent',
          amountMinor: 500_000,
          billingDay: 31,
          cadence: 'monthly',
          nextDueDate: '2026-01-31',
          isActive: true,
        },
      ],
    });

    expect(forecast.points[0]).toMatchObject({
      date: '2026-02-27',
      projectedBalanceMinor: 1_000_000,
      scheduledDeltaMinor: 0,
      variableSpendEstimateMinor: 0,
    });
    const monthEnd = forecast.points.find((point) => point.date === '2026-02-28');
    expect(monthEnd?.scheduledDeltaMinor).toBe(-600_000);
    expect(monthEnd?.projectedBalanceMinor).toBe(400_000);
    expect(monthEnd?.events).toEqual(expect.arrayContaining(['-Statement fee', 'Bill: Rent']));
  });

  it('computes transparent 0-100 Financial Health Score, Latte Factor leaks, and 1.5x category anomalies', () => {
    const score = calculateFinancialHealthScore({
      monthlyIncomeMinor: 10_000_000,
      monthlyExpenseMinor: 7_500_000,
      budgetsWithSpend: [
        { limitMinor: 2_000_000, spentMinor: 1_500_000 },
        { limitMinor: 1_000_000, spentMinor: 1_100_000 },
      ],
      emergencySavedMinor: 15_000_000,
      monthlyNeedsMinor: 5_000_000,
      monthlyDebtPaymentMinor: 1_000_000,
    });
    expect(score.totalScore).toBe(76);
    expect(score.savingsRateScore).toBe(30);
    expect(score.budgetAdherenceScore).toBe(13);
    expect(score.emergencyFundScore).toBe(13);
    expect(score.debtToIncomeScore).toBe(20);

    const leaks = detectLatteFactorAndAnomalies({
      referenceMonthKey: '2026-12',
      transactions: [
        {
          id: '1',
          categoryId: 'cat-food',
          type: 'expense',
          baseAmountMinor: 35_000,
          feeMinor: 2_500,
          merchantName: 'Kopi',
          note: null,
          occurredAt: '2026-12-02T04:00:00Z',
        },
        {
          id: '2',
          categoryId: 'cat-food',
          type: 'expense',
          baseAmountMinor: 600_000,
          feeMinor: 0,
          merchantName: 'Groceries',
          note: null,
          occurredAt: '2026-12-03T04:00:00Z',
        },
        {
          id: '3',
          categoryId: 'cat-food',
          type: 'expense',
          baseAmountMinor: 300_000,
          feeMinor: 0,
          merchantName: 'Old',
          note: null,
          occurredAt: '2026-11-05T04:00:00Z',
        },
      ],
    });
    expect(leaks.smallFrequentCount).toBe(1);
    expect(leaks.totalLeakMinor).toBe(37_500);
    expect(leaks.anomalies[0]?.categoryId).toBe('cat-food');
    expect(leaks.anomalies[0]?.spikeRatio).toBeGreaterThanOrEqual(1.5);
  });

  it('computes dynamic 3x/6x/12x emergency fund target with < 3 months history and income-only Zakat 2.5%', () => {
    const ef = calculateDynamicEmergencyFundTarget({
      referenceMonthKey: '2026-12',
      monthsMultiplier: 6,
      currentSavedMinor: 9_000_000,
      categories: [{ id: 'cat-needs', budgetBucket: 'needs' }],
      transactions: [
        {
          categoryId: 'cat-needs',
          type: 'expense',
          baseAmountMinor: 3_000_000,
          occurredAt: '2026-12-01T00:00:00Z',
        },
      ],
    });
    expect(ef.monthsObserved).toBe(1);
    expect(ef.recommendedTargetMinor).toBe(18_000_000);
    expect(ef.progressPct).toBe(50);

    const pockets = [
      {
        id: 'p-zakat',
        kind: 'zakat' as const,
        name: 'Zakat 2.5%',
        percentageBps: 250,
        autoAllocateOnIncome: true,
        isActive: true,
      },
    ];
    expect(
      computeIncomePocketAllocations({ txType: 'transfer', amountMinor: 10_000_000, pockets }),
    ).toEqual([]);
    const incomeAlloc = computeIncomePocketAllocations({
      txType: 'income',
      amountMinor: 10_000_000,
      pockets,
    });
    expect(incomeAlloc[0]?.allocatedMinor).toBe(250_000);
  });

  it('evaluates portfolio manual overrides, bill price hikes, and streak progression', () => {
    const portfolio = evaluateInvestmentPortfolio(
      [
        {
          id: 'h1',
          assetClass: 'gold',
          symbol: 'GOLD:XAU_IDR_GRAM',
          displayName: 'Antam Gold',
          quantity: 10,
          avgBuyPriceMinor: 1_200_000,
          manualPriceMinor: 1_450_000,
          currencyCode: 'IDR',
        },
      ],
      { 'GOLD:XAU_IDR_GRAM': 1_400_000 },
    );
    expect(portfolio.holdings[0]?.priceSource).toBe('manual_override');
    expect(portfolio.totalUnrealizedPnlMinor).toBe(2_500_000);

    const bills = evaluateBillPriceHikesAndReminders(
      [
        {
          id: 'bill-1',
          name: 'Streaming',
          amountMinor: 186_000,
          previousAmountMinor: 159_000,
          nextDueDate: '2026-12-06',
          remindDaysBefore: [3, 1],
          isActive: true,
        },
      ],
      '2026-12-03',
    );
    expect(bills[0]?.hasPriceHike).toBe(true);
    expect(bills[0]?.priceHikeDeltaMinor).toBe(27_000);
    expect(bills[0]?.shouldNotifyToday).toBe(true);

    const streak = updateStreakAndNetWorthTier({
      enabled: true,
      currentStreakDays: 4,
      longestStreakDays: 4,
      lastLoggedDate: '2026-12-02',
      todayDate: '2026-12-03',
      netWorthMinor: 60_000_000,
    });
    expect(streak.currentStreakDays).toBe(5);
    expect(streak.netWorthTier).toBe('Planner');
  });
});
