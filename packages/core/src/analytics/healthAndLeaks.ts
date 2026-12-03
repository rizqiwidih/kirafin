import type { BudgetBucket } from '../types/domain';

export interface HealthScoreBreakdown {
  readonly totalScore: number;
  readonly savingsRateScore: number;
  readonly budgetAdherenceScore: number;
  readonly emergencyFundScore: number;
  readonly debtToIncomeScore: number;
  readonly savingsRatePct: number;
  readonly emergencyMonthsCovered: number;
  readonly debtToIncomePct: number;
}

export function calculateFinancialHealthScore(params: {
  readonly monthlyIncomeMinor: number;
  readonly monthlyExpenseMinor: number;
  readonly budgetsWithSpend: ReadonlyArray<{ limitMinor: number; spentMinor: number }>;
  readonly emergencySavedMinor: number;
  readonly monthlyNeedsMinor: number;
  readonly monthlyDebtPaymentMinor: number;
}): HealthScoreBreakdown {
  // 1. Savings Rate pillar (0..30 pts; >= 20% savings rate earns full 30 pts).
  const monthlySavings = Math.max(0, params.monthlyIncomeMinor - params.monthlyExpenseMinor);
  const savingsRatePct =
    params.monthlyIncomeMinor > 0
      ? Math.round((monthlySavings * 100) / params.monthlyIncomeMinor)
      : 0;
  const savingsRateScore = Math.min(30, Math.max(0, Math.round((savingsRatePct / 20) * 30)));

  // 2. Budget Adherence pillar (0..25 pts).
  let budgetAdherenceScore = 25;
  if (params.budgetsWithSpend.length > 0) {
    const withinLimit = params.budgetsWithSpend.filter(
      (b) => b.limitMinor > 0 && b.spentMinor <= b.limitMinor,
    ).length;
    budgetAdherenceScore = Math.round((withinLimit / params.budgetsWithSpend.length) * 25);
  }

  // 3. Emergency Fund pillar (0..25 pts; 6 months of Needs earns full 25 pts).
  const emergencyMonthsCovered =
    params.monthlyNeedsMinor > 0
      ? Number((params.emergencySavedMinor / params.monthlyNeedsMinor).toFixed(2))
      : params.emergencySavedMinor > 0
        ? 6
        : 0;
  const emergencyFundScore = Math.min(
    25,
    Math.max(0, Math.round((emergencyMonthsCovered / 6) * 25)),
  );

  // 4. Debt-to-Income pillar (0..20 pts; <= 10% earns 20 pts, >= 50% earns 0 pts).
  const debtToIncomePct =
    params.monthlyIncomeMinor > 0
      ? Math.round((params.monthlyDebtPaymentMinor * 100) / params.monthlyIncomeMinor)
      : params.monthlyDebtPaymentMinor > 0
        ? 100
        : 0;
  let debtToIncomeScore = 20;
  if (debtToIncomePct > 10) {
    const excessRatio = Math.min(1, (debtToIncomePct - 10) / 40);
    debtToIncomeScore = Math.round(20 * (1 - excessRatio));
  }

  return {
    totalScore: savingsRateScore + budgetAdherenceScore + emergencyFundScore + debtToIncomeScore,
    savingsRateScore,
    budgetAdherenceScore,
    emergencyFundScore,
    debtToIncomeScore,
    savingsRatePct,
    emergencyMonthsCovered,
    debtToIncomePct,
  };
}

export interface LeakTransactionInput {
  readonly id: string;
  readonly categoryId: string | null;
  readonly type: 'expense' | 'income' | 'transfer' | 'adjustment';
  readonly baseAmountMinor: number;
  readonly feeMinor: number;
  readonly merchantName: string | null;
  readonly note: string | null;
  readonly occurredAt: string;
  readonly deletedAt?: string | null;
}

export interface CategoryAnomaly {
  readonly categoryId: string;
  readonly currentMonthMinor: number;
  readonly trailingThreeMonthAvgMinor: number;
  readonly spikeRatio: number;
}

export interface LatteFactorSummary {
  readonly smallFrequentCount: number;
  readonly smallFrequentTotalMinor: number;
  readonly adminAndDeliveryFeesMinor: number;
  readonly totalLeakMinor: number;
  readonly anomalies: readonly CategoryAnomaly[];
}

export function detectLatteFactorAndAnomalies(params: {
  readonly transactions: readonly LeakTransactionInput[];
  readonly referenceMonthKey: string;
  readonly smallSpendThresholdMinor?: number;
}): LatteFactorSummary {
  const smallThreshold = params.smallSpendThresholdMinor ?? 75_000;
  const active = params.transactions.filter((tx) => !tx.deletedAt);

  const smallFrequentTxs = active.filter(
    (tx) =>
      tx.type === 'expense' &&
      tx.occurredAt.slice(0, 7) === params.referenceMonthKey &&
      tx.baseAmountMinor > 0 &&
      tx.baseAmountMinor <= smallThreshold,
  );
  const smallFrequentTotalMinor = smallFrequentTxs.reduce((sum, tx) => sum + tx.baseAmountMinor, 0);

  const adminAndDeliveryFeesMinor = active
    .filter((tx) => tx.occurredAt.slice(0, 7) === params.referenceMonthKey)
    .reduce((sum, tx) => sum + tx.feeMinor, 0);

  // Build trailing 3-month baseline excluding the active reference month to spot >= 1.5x spikes.
  const currentByCategory = new Map<string, number>();
  const baselineMonthsByCategory = new Map<string, Map<string, number>>();

  const refYear = Number.parseInt(params.referenceMonthKey.slice(0, 4), 10);
  const refMonth = Number.parseInt(params.referenceMonthKey.slice(5, 7), 10);
  const trailingKeys = new Set<string>();
  for (let mOffset = 1; mOffset <= 3; mOffset += 1) {
    const d = new Date(Date.UTC(refYear, refMonth - 1 - mOffset, 1));
    trailingKeys.add(d.toISOString().slice(0, 7));
  }

  for (const tx of active) {
    if (tx.type !== 'expense' || !tx.categoryId) continue;
    const monthKey = tx.occurredAt.slice(0, 7);
    if (monthKey === params.referenceMonthKey) {
      currentByCategory.set(
        tx.categoryId,
        (currentByCategory.get(tx.categoryId) ?? 0) + tx.baseAmountMinor,
      );
    } else if (trailingKeys.has(monthKey)) {
      let monthMap = baselineMonthsByCategory.get(tx.categoryId);
      if (!monthMap) {
        monthMap = new Map<string, number>();
        baselineMonthsByCategory.set(tx.categoryId, monthMap);
      }
      monthMap.set(monthKey, (monthMap.get(monthKey) ?? 0) + tx.baseAmountMinor);
    }
  }

  const anomalies: CategoryAnomaly[] = [];
  for (const [categoryId, currentMinor] of currentByCategory.entries()) {
    const monthMap = baselineMonthsByCategory.get(categoryId);
    if (!monthMap || monthMap.size === 0) continue;
    const totalBaseline = Array.from(monthMap.values()).reduce((sum, v) => sum + v, 0);
    const avgBaseline = Math.round(totalBaseline / monthMap.size);
    if (avgBaseline <= 0) continue;
    const ratio = Number((currentMinor / avgBaseline).toFixed(2));
    if (ratio >= 1.5) {
      anomalies.push({
        categoryId,
        currentMonthMinor: currentMinor,
        trailingThreeMonthAvgMinor: avgBaseline,
        spikeRatio: ratio,
      });
    }
  }

  return {
    smallFrequentCount: smallFrequentTxs.length,
    smallFrequentTotalMinor,
    adminAndDeliveryFeesMinor,
    totalLeakMinor: smallFrequentTotalMinor + adminAndDeliveryFeesMinor,
    anomalies,
  };
}

export interface BillAlertInput {
  readonly id: string;
  readonly name: string;
  readonly amountMinor: number;
  readonly previousAmountMinor: number | null;
  readonly nextDueDate: string;
  readonly remindDaysBefore: readonly number[];
  readonly isActive: boolean;
}

export interface BillAlertSummary {
  readonly billId: string;
  readonly name: string;
  readonly priceHikeDeltaMinor: number;
  readonly hasPriceHike: boolean;
  readonly daysUntilDue: number;
  readonly shouldNotifyToday: boolean;
}

export function evaluateBillPriceHikesAndReminders(
  bills: readonly BillAlertInput[],
  referenceDate: string,
): BillAlertSummary[] {
  const refMs = Date.parse(`${referenceDate}T00:00:00.000Z`);

  return bills
    .filter((b) => b.isActive)
    .map((bill) => {
      const dueMs = Date.parse(`${bill.nextDueDate}T00:00:00.000Z`);
      const daysUntilDue = Math.round((dueMs - refMs) / 86_400_000);
      const priceHikeDeltaMinor =
        bill.previousAmountMinor !== null && bill.amountMinor > bill.previousAmountMinor
          ? bill.amountMinor - bill.previousAmountMinor
          : 0;
      return {
        billId: bill.id,
        name: bill.name,
        priceHikeDeltaMinor,
        hasPriceHike: priceHikeDeltaMinor > 0,
        daysUntilDue,
        shouldNotifyToday: bill.remindDaysBefore.includes(daysUntilDue),
      };
    });
}

export type { BudgetBucket };
