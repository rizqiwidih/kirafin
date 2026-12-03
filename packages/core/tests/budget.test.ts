import { describe, expect, it } from 'vitest';
import {
  calculateAllocationBuckets,
  calculateDailySafeToSpend,
  evaluateCategoryBudget,
  getLocalDateParts,
  getPaydayCycleBounds,
  resolvePaydayDateForMonth,
} from '../src/index';

describe('budget/paydayCycle', () => {
  it('converts midnight UTC timestamps into Asia/Jakarta local calendar dates', () => {
    // 2026-12-01T17:30:00Z is 2026-12-02 00:30 WIB (UTC+7).
    const parts = getLocalDateParts('2026-12-01T17:30:00Z', 'Asia/Jakarta');
    expect(parts.isoDate).toBe('2026-12-02');
    expect(parts.day).toBe(2);
  });

  it('clamps month-end paydays and applies weekend shift rules', () => {
    expect(resolvePaydayDateForMonth(2026, 2, 31, 'none')).toBe('2026-02-28');
    expect(resolvePaydayDateForMonth(2024, 2, 31, 'none')).toBe('2024-02-29');
    // 2026-10-25 is a Sunday.
    expect(resolvePaydayDateForMonth(2026, 10, 25, 'previous_friday')).toBe('2026-10-23');
    expect(resolvePaydayDateForMonth(2026, 10, 25, 'next_monday')).toBe('2026-10-26');
    // 2026-07-25 is a Saturday.
    expect(resolvePaydayDateForMonth(2026, 7, 25, 'previous_friday')).toBe('2026-07-24');
    expect(resolvePaydayDateForMonth(2026, 7, 25, 'next_monday')).toBe('2026-07-27');
  });

  it('computes payday cycle bounds across month boundaries', () => {
    const cycle = getPaydayCycleBounds({
      referenceIsoUtc: '2026-12-03T05:00:00Z',
      paydayDay: 25,
      weekendShift: 'none',
      timeZone: 'Asia/Jakarta',
    });
    expect(cycle.cycleKey).toBe('2026-11');
    expect(cycle.startDate).toBe('2026-11-25');
    expect(cycle.endDate).toBe('2026-12-24');
    expect(cycle.totalDays).toBe(30);
    expect(cycle.daysElapsed).toBe(9);
    expect(cycle.daysRemaining).toBe(22);
    expect(() => getLocalDateParts('not-a-date')).toThrow();
    expect(() => resolvePaydayDateForMonth(2026, 12, 32)).toThrow(RangeError);
    expect(resolvePaydayDateForMonth(2026, 12, 1, 'previous_friday')).toBe('2026-12-01');
    expect(resolvePaydayDateForMonth(2026, 12, 1, 'next_monday')).toBe('2026-12-01');
  });
});

describe('budget/budgetEngine', () => {
  it('computes 50/30/20 allocation buckets and variances', () => {
    const summary = calculateAllocationBuckets([
      { type: 'income', baseAmountMinor: 10_000_000, bucket: 'none' },
      { type: 'expense', baseAmountMinor: 4_500_000, bucket: 'needs' },
      { type: 'expense', baseAmountMinor: 3_500_000, bucket: 'wants' },
      { type: 'expense', baseAmountMinor: 2_000_000, bucket: 'savings' },
      {
        type: 'expense',
        baseAmountMinor: 999_999,
        bucket: 'wants',
        deletedAt: '2026-12-01T00:00:00Z',
      },
    ]);

    expect(summary.totalIncomeMinor).toBe(10_000_000);
    expect(summary.buckets[0]).toMatchObject({
      bucket: 'needs',
      actualMinor: 4_500_000,
      actualPct: 45,
      targetMinor: 5_000_000,
      varianceMinor: 500_000,
    });
    expect(summary.buckets[1]).toMatchObject({
      bucket: 'wants',
      actualMinor: 3_500_000,
      actualPct: 35,
      targetMinor: 3_000_000,
      varianceMinor: -500_000,
    });

    const noIncomeSummary = calculateAllocationBuckets([
      { type: 'expense', baseAmountMinor: 100_000, bucket: 'needs' },
    ]);
    expect(noIncomeSummary.buckets[0]?.actualPct).toBe(100);
    expect(() =>
      calculateAllocationBuckets([], { needsPct: 60, wantsPct: 30, savingsPct: 20 }),
    ).toThrow(RangeError);
  });

  it('evaluates category budget thresholds at 80% warning and 100%+ breach', () => {
    expect(
      evaluateCategoryBudget({ categoryId: 'c1', limitMinor: 1_000_000, spentMinor: 790_000 })
        .status,
    ).toBe('on_track');
    expect(
      evaluateCategoryBudget({ categoryId: 'c1', limitMinor: 1_000_000, spentMinor: 800_000 })
        .status,
    ).toBe('warning');
    expect(
      evaluateCategoryBudget({ categoryId: 'c1', limitMinor: 1_000_000, spentMinor: 1_150_000 }),
    ).toMatchObject({
      status: 'exceeded',
      overMinor: 150_000,
      remainingMinor: 0,
    });
    expect(evaluateCategoryBudget({ categoryId: 'c1', limitMinor: 0, spentMinor: 0 }).status).toBe(
      'on_track',
    );
    expect(
      evaluateCategoryBudget({ categoryId: 'c1', limitMinor: 0, spentMinor: 50_000 }).status,
    ).toBe('exceeded');
    expect(() =>
      evaluateCategoryBudget({ categoryId: 'c1', limitMinor: -1, spentMinor: 0 }),
    ).toThrow(RangeError);
    expect(() =>
      evaluateCategoryBudget({
        categoryId: 'c1',
        limitMinor: 100,
        spentMinor: 0,
        alertThresholdPct: 101,
      }),
    ).toThrow(RangeError);
  });

  it('calculates Daily Safe-to-Spend and clamps edge cases cleanly', () => {
    const normal = calculateDailySafeToSpend({
      cycleBudgetMinor: 5_000_000,
      cycleSpentMinor: 2_000_000,
      upcomingUnpaidBillsMinor: 500_000,
      daysRemaining: 10,
    });
    expect(normal).toEqual({
      dailySafeMinor: 250_000,
      spendableRemainingMinor: 2_500_000,
      effectiveDaysRemaining: 10,
      isDeficit: false,
    });

    const zeroDays = calculateDailySafeToSpend({
      cycleBudgetMinor: 500_000,
      cycleSpentMinor: 200_000,
      upcomingUnpaidBillsMinor: 0,
      daysRemaining: 0,
    });
    expect(zeroDays.effectiveDaysRemaining).toBe(1);
    expect(zeroDays.dailySafeMinor).toBe(300_000);

    const deficit = calculateDailySafeToSpend({
      cycleBudgetMinor: 1_000_000,
      cycleSpentMinor: 900_000,
      upcomingUnpaidBillsMinor: 400_000,
      daysRemaining: 5,
    });
    expect(deficit).toEqual({
      dailySafeMinor: 0,
      spendableRemainingMinor: 0,
      effectiveDaysRemaining: 5,
      isDeficit: true,
    });
  });
});
