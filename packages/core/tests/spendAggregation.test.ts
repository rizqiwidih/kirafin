import { describe, expect, it } from 'vitest';
import { aggregateExpenseSpend } from '../src/budget/budgetEngine';

describe('@kirafin/core split-aware expense aggregation', () => {
  it('keeps the split parent total but allocates category/bucket spend to children', () => {
    const bucketByCategory = new Map([
      ['cat-needs', 'needs'],
      ['cat-wants', 'wants'],
    ] as const);

    const result = aggregateExpenseSpend({
      transactions: [
        {
          id: 'split-parent',
          type: 'expense',
          categoryId: null,
          baseAmountMinor: 100_000,
        },
        {
          id: 'plain',
          type: 'expense',
          categoryId: 'cat-wants',
          baseAmountMinor: 40_000,
        },
        {
          id: 'income',
          type: 'income',
          categoryId: null,
          baseAmountMinor: 500_000,
        },
      ],
      splits: [
        {
          transactionId: 'split-parent',
          categoryId: 'cat-needs',
          amountMinor: 60_000,
        },
        {
          transactionId: 'split-parent',
          categoryId: 'cat-wants',
          amountMinor: 40_000,
        },
        {
          transactionId: 'split-parent',
          categoryId: 'cat-needs',
          amountMinor: 99_000,
          deletedAt: '2026-12-05T00:00:00.000Z',
        },
      ],
      bucketByCategory,
    });

    // Parent total is counted once for overall spend.
    expect(result.totalExpenseMinor).toBe(140_000);
    expect(result.byCategory.get('cat-needs')).toBe(60_000);
    expect(result.byCategory.get('cat-wants')).toBe(80_000);
    expect(result.byBucket).toEqual({ needs: 60_000, wants: 80_000, savings: 0, none: 0 });
    expect(result.expenseInputs).toHaveLength(3);
  });
});
