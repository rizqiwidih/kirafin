import { assertSafeMinorAmount, divideHalfUp } from '../math/rounding';
import type { BudgetBucket, TxType } from '../types/domain';

export interface AllocationTarget {
  readonly needsPct: number;
  readonly wantsPct: number;
  readonly savingsPct: number;
}

export interface AllocationBucketSummary {
  readonly bucket: Exclude<BudgetBucket, 'none'>;
  readonly actualMinor: number;
  readonly actualPct: number;
  readonly targetMinor: number;
  readonly targetPct: number;
  readonly varianceMinor: number;
}

export interface AllocationSummary {
  readonly totalIncomeMinor: number;
  readonly totalAllocatedMinor: number;
  readonly buckets: readonly AllocationBucketSummary[];
}

export interface AllocationTxInput {
  readonly type: TxType;
  readonly baseAmountMinor: number;
  readonly bucket: BudgetBucket;
  readonly deletedAt?: string | null;
}

export function calculateAllocationBuckets(
  transactions: readonly AllocationTxInput[],
  target: AllocationTarget = { needsPct: 50, wantsPct: 30, savingsPct: 20 },
): AllocationSummary {
  if (target.needsPct + target.wantsPct + target.savingsPct !== 100) {
    throw new RangeError('Budget allocation percentages must sum to 100');
  }

  let totalIncomeMinor = 0;
  let needsMinor = 0;
  let wantsMinor = 0;
  let savingsMinor = 0;

  for (const tx of transactions) {
    if (tx.deletedAt) continue;
    assertSafeMinorAmount(tx.baseAmountMinor, 'baseAmountMinor');

    if (tx.type === 'income') {
      totalIncomeMinor += tx.baseAmountMinor;
      continue;
    }

    if (tx.type === 'expense') {
      if (tx.bucket === 'needs') needsMinor += tx.baseAmountMinor;
      else if (tx.bucket === 'wants') wantsMinor += tx.baseAmountMinor;
      else if (tx.bucket === 'savings') savingsMinor += tx.baseAmountMinor;
    }
  }

  const totalAllocatedMinor = needsMinor + wantsMinor + savingsMinor;
  const referenceBase = totalIncomeMinor > 0 ? totalIncomeMinor : totalAllocatedMinor;

  const buildRow = (
    bucket: Exclude<BudgetBucket, 'none'>,
    actualMinor: number,
    targetPct: number,
  ): AllocationBucketSummary => {
    const targetMinor = totalIncomeMinor > 0 ? divideHalfUp(totalIncomeMinor * targetPct, 100) : 0;
    const actualPct = referenceBase > 0 ? divideHalfUp(actualMinor * 100, referenceBase) : 0;
    return {
      bucket,
      actualMinor,
      actualPct,
      targetMinor,
      targetPct,
      varianceMinor: targetMinor - actualMinor,
    };
  };

  return {
    totalIncomeMinor,
    totalAllocatedMinor,
    buckets: [
      buildRow('needs', needsMinor, target.needsPct),
      buildRow('wants', wantsMinor, target.wantsPct),
      buildRow('savings', savingsMinor, target.savingsPct),
    ],
  };
}

export type BudgetThresholdStatus = 'on_track' | 'warning' | 'exceeded';

export interface CategoryBudgetInput {
  readonly categoryId: string;
  readonly limitMinor: number;
  readonly spentMinor: number;
  readonly alertThresholdPct?: number;
}

export interface CategoryBudgetEvaluation {
  readonly categoryId: string;
  readonly limitMinor: number;
  readonly spentMinor: number;
  readonly remainingMinor: number;
  readonly overMinor: number;
  readonly usedPct: number;
  readonly status: BudgetThresholdStatus;
}

export function evaluateCategoryBudget(input: CategoryBudgetInput): CategoryBudgetEvaluation {
  assertSafeMinorAmount(input.limitMinor, 'limitMinor');
  assertSafeMinorAmount(input.spentMinor, 'spentMinor');
  if (input.limitMinor < 0 || input.spentMinor < 0) {
    throw new RangeError('Budget limit and spent amounts cannot be negative');
  }

  const warningPct = input.alertThresholdPct ?? 80;
  if (!Number.isSafeInteger(warningPct) || warningPct < 1 || warningPct > 100) {
    throw new RangeError('alertThresholdPct must be between 1 and 100');
  }

  if (input.limitMinor === 0) {
    return {
      categoryId: input.categoryId,
      limitMinor: 0,
      spentMinor: input.spentMinor,
      remainingMinor: 0,
      overMinor: input.spentMinor,
      usedPct: input.spentMinor > 0 ? 100 : 0,
      status: input.spentMinor > 0 ? 'exceeded' : 'on_track',
    };
  }

  const usedPct = divideHalfUp(input.spentMinor * 100, input.limitMinor);
  const remainingMinor = Math.max(0, input.limitMinor - input.spentMinor);
  const overMinor = Math.max(0, input.spentMinor - input.limitMinor);

  let status: BudgetThresholdStatus = 'on_track';
  if (input.spentMinor > input.limitMinor) {
    status = 'exceeded';
  } else if (usedPct >= warningPct) {
    status = 'warning';
  }

  return {
    categoryId: input.categoryId,
    limitMinor: input.limitMinor,
    spentMinor: input.spentMinor,
    remainingMinor,
    overMinor,
    usedPct,
    status,
  };
}

export interface SafeToSpendInput {
  readonly cycleBudgetMinor: number;
  readonly cycleSpentMinor: number;
  readonly upcomingUnpaidBillsMinor: number;
  readonly daysRemaining: number;
}

export interface SafeToSpendResult {
  readonly dailySafeMinor: number;
  readonly spendableRemainingMinor: number;
  readonly effectiveDaysRemaining: number;
  readonly isDeficit: boolean;
}

export function calculateDailySafeToSpend(input: SafeToSpendInput): SafeToSpendResult {
  assertSafeMinorAmount(input.cycleBudgetMinor, 'cycleBudgetMinor');
  assertSafeMinorAmount(input.cycleSpentMinor, 'cycleSpentMinor');
  assertSafeMinorAmount(input.upcomingUnpaidBillsMinor, 'upcomingUnpaidBillsMinor');

  if (!Number.isSafeInteger(input.daysRemaining) || input.daysRemaining < 0) {
    throw new RangeError('daysRemaining must be a non-negative integer');
  }

  const effectiveDaysRemaining = Math.max(1, input.daysRemaining);
  const rawRemaining =
    input.cycleBudgetMinor - input.cycleSpentMinor - input.upcomingUnpaidBillsMinor;
  const isDeficit = rawRemaining <= 0;
  const spendableRemainingMinor = Math.max(0, rawRemaining);
  const dailySafeMinor =
    spendableRemainingMinor === 0
      ? 0
      : Math.floor(spendableRemainingMinor / effectiveDaysRemaining);

  return {
    dailySafeMinor,
    spendableRemainingMinor,
    effectiveDaysRemaining,
    isDeficit,
  };
}
