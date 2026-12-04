import { describe, expect, it } from 'vitest';
import { coupleSummary } from '../src/planning/coupleViews';

describe('couple summary', () => {
  it('summarizes couple goals, shared balance, and cycle spend', () => {
    expect(
      coupleSummary({
        goals: [{ targetMinor: 100_000, savedMinor: 25_000 }],
        wallets: [
          { cachedBalanceMinor: 100_000, includeInTotalBalance: true },
          { cachedBalanceMinor: 50_000, includeInTotalBalance: true },
          { cachedBalanceMinor: 900_000, includeInTotalBalance: false },
        ],
        cycleTransactions: [
          { amountMinor: 30_000, type: 'expense' },
          { amountMinor: 70_000, type: 'income' },
        ],
      }),
    ).toEqual({ goalProgressPct: 25, sharedTotalMinor: 150_000, cycleSpendMinor: 30_000 });
  });

  it('returns zeros for an empty couple space', () => {
    expect(coupleSummary({ goals: [], wallets: [], cycleTransactions: [] })).toEqual({
      goalProgressPct: 0,
      sharedTotalMinor: 0,
      cycleSpendMinor: 0,
    });
  });
});
