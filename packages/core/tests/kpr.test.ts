import { describe, expect, it } from 'vitest';
import { computeKpr } from '../src/planning/kpr';

describe('KPR engine', () => {
  it('matches the 20 year vector', () => {
    const result = computeKpr({
      priceMinor: 850_000_000,
      downPaymentMinor: 170_000_000,
      tenorYears: 20,
      scheme: 'annuity',
      fixYears: 3,
      fixRateBps: 375,
      floatingRateBps: 1100,
      startDate: '2026-12-04',
    });
    expect(result.firstInstallmentMinor).toBe(4_031_641);
    expect(result.installmentAfterFixMinor).toBe(6_593_370);
    expect(result.principalMinor).toBe(680_000_000);
    expect(result.payoffYear).toBe(2046);
    expect(result.payoffMonth).toBe(12);
  });

  it('matches the 15 year vector', () => {
    const result = computeKpr({
      priceMinor: 500_000_000,
      downPaymentMinor: 100_000_000,
      tenorYears: 15,
      scheme: 'annuity',
      fixYears: 5,
      fixRateBps: 500,
      floatingRateBps: 1200,
      startDate: '2026-12-04',
    });
    expect(result.firstInstallmentMinor).toBe(3_163_175);
    expect(result.installmentAfterFixMinor).toBe(4_278_711);
    expect(result.principalMinor).toBe(400_000_000);
    expect(result.payoffYear).toBe(2041);
    expect(result.payoffMonth).toBe(12);
  });

  it('returns zeros when the down payment covers the price', () => {
    const result = computeKpr({
      priceMinor: 100_000_000,
      downPaymentMinor: 100_000_000,
      tenorYears: 10,
      scheme: 'annuity',
      fixYears: 2,
      fixRateBps: 500,
      floatingRateBps: 1000,
      startDate: '2026-12-04',
    });
    expect(result.firstInstallmentMinor).toBe(0);
    expect(result.principalMinor).toBe(0);
  });
});
