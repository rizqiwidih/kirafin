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

export interface SpendAggregationTx {
  readonly id: string;
  readonly type: TxType;
  readonly categoryId: string | null;
  readonly baseAmountMinor: number;
  readonly deletedAt?: string | null;
}

export interface SpendAggregationSplit {
  readonly transactionId: string;
  readonly categoryId: string;
  readonly amountMinor: number;
  readonly deletedAt?: string | null;
}

export interface ExpenseSpendAggregation {
  readonly totalExpenseMinor: number;
  readonly byCategory: ReadonlyMap<string, number>;
  readonly byBucket: Readonly<Record<BudgetBucket, number>>;
  readonly expenseInputs: readonly AllocationTxInput[];
}

// Split parents carry no category and must not be counted twice: their total
// stays in `totalExpenseMinor`, while category/bucket spend comes from children.
export function aggregateExpenseSpend(params: {
  readonly transactions: readonly SpendAggregationTx[];
  readonly splits: readonly SpendAggregationSplit[];
  readonly bucketByCategory: ReadonlyMap<string, BudgetBucket>;
}): ExpenseSpendAggregation {
  const splitsByTx = new Map<string, SpendAggregationSplit[]>();
  for (const split of params.splits) {
    if (split.deletedAt) continue;
    const list = splitsByTx.get(split.transactionId) ?? [];
    list.push(split);
    splitsByTx.set(split.transactionId, list);
  }

  const byCategory = new Map<string, number>();
  const byBucket: Record<BudgetBucket, number> = {
    needs: 0,
    wants: 0,
    savings: 0,
    none: 0,
  };
  const expenseInputs: AllocationTxInput[] = [];
  let totalExpenseMinor = 0;

  for (const tx of params.transactions) {
    if (tx.type !== 'expense' || tx.deletedAt) continue;
    totalExpenseMinor += tx.baseAmountMinor;

    const children = splitsByTx.get(tx.id);
    const lines =
      children && children.length > 0
        ? children.map((split) => ({
            categoryId: split.categoryId,
            amountMinor: split.amountMinor,
          }))
        : tx.categoryId
          ? [{ categoryId: tx.categoryId, amountMinor: tx.baseAmountMinor }]
          : [];

    for (const line of lines) {
      byCategory.set(line.categoryId, (byCategory.get(line.categoryId) ?? 0) + line.amountMinor);
      const bucket = params.bucketByCategory.get(line.categoryId) ?? 'none';
      byBucket[bucket] += line.amountMinor;
      expenseInputs.push({
        type: 'expense',
        baseAmountMinor: line.amountMinor,
        bucket,
        deletedAt: null,
      });
    }
  }

  return { totalExpenseMinor, byCategory, byBucket, expenseInputs };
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
