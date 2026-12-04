import { describe, expect, it } from 'vitest';
import { computeBudgetSplit } from '../src/budget/budgetSplit';

describe('50/30/20 split', () => {
  it('matches the 8 juta vector', () => {
    expect(
      computeBudgetSplit({ incomeMinor: 8_000_000, paydayDay: 25, today: '2026-12-04' }),
    ).toEqual({
      needsMinor: 4_000_000,
      wantsMinor: 2_400_000,
      savingsMinor: 1_600_000,
      dailySafeMinor: 304_761,
      daysUntilPayday: 21,
    });
  });

  it('matches the 12,5 juta vector', () => {
    expect(
      computeBudgetSplit({ incomeMinor: 12_500_000, paydayDay: 1, today: '2026-12-04' }),
    ).toEqual({
      needsMinor: 6_250_000,
      wantsMinor: 3_750_000,
      savingsMinor: 2_500_000,
      dailySafeMinor: 357_142,
      daysUntilPayday: 28,
    });
  });

  it('counts a full month when today is payday', () => {
    expect(
      computeBudgetSplit({ incomeMinor: 8_000_000, paydayDay: 4, today: '2026-12-04' })
        .daysUntilPayday,
    ).toBe(31);
  });
});
