import { describe, expect, it } from 'vitest';
import {
  addMonthsClamped,
  allocateExactShares,
  applyBasisPoints,
  assertSafeMinorAmount,
  calculateInstallmentSchedule,
  convertFxMinor,
  divideHalfUp,
  evaluateCalculatorExpression,
  FX_RATE_SCALE,
  formatMoney,
  generateUuidV7,
  parseFxRateToScaled,
  parseMoneyInput,
} from '../src/index';

describe('math/rounding & minor-unit invariants', () => {
  it('rejects floats and unsafe integers', () => {
    expect(() => assertSafeMinorAmount(12.5)).toThrow(RangeError);
    expect(() => assertSafeMinorAmount(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
    expect(assertSafeMinorAmount(0)).toBe(0);
    expect(assertSafeMinorAmount(-5000)).toBe(-5000);
  });

  it('performs deterministic half-up integer division', () => {
    expect(divideHalfUp(5, 2)).toBe(3);
    expect(divideHalfUp(-5, 2)).toBe(-3);
    expect(divideHalfUp(5, -2)).toBe(-3);
    expect(divideHalfUp(-5, -2)).toBe(3);
    expect(divideHalfUp(1, 3)).toBe(0);
    expect(divideHalfUp(-1, 3)).toBe(0);
    expect(divideHalfUp(2, 3)).toBe(1);
    expect(() => divideHalfUp(10, 0)).toThrow(RangeError);
  });

  it('applies basis points accurately', () => {
    expect(applyBasisPoints(1_000_000, 250)).toBe(25_000);
    expect(applyBasisPoints(100, 50)).toBe(1);
    expect(() => applyBasisPoints(100, -1)).toThrow(RangeError);
  });

  it('allocates exact shares with zero drift across 100 prime/arbitrary inputs', () => {
    expect(allocateExactShares(100_000, 3)).toEqual([33_334, 33_333, 33_333]);
    expect(allocateExactShares(-100_000, 3)).toEqual([-33_334, -33_333, -33_333]);
    expect(allocateExactShares(0, [1, 2])).toEqual([0, 0]);
    expect(allocateExactShares(10, [0, 3, 7])).toEqual([0, 3, 7]);
    expect(allocateExactShares(1, [0, 1, 1])).toEqual([0, 1, 0]);

    for (let i = 1; i <= 100; i += 1) {
      const total = i * 997 + 13;
      const count = (i % 7) + 1;
      const parts = allocateExactShares(total, count);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }

    expect(() => allocateExactShares(100, [])).toThrow(RangeError);
    expect(() => allocateExactShares(100, [-1, 2])).toThrow(RangeError);
    expect(() => allocateExactShares(100, [0, 0])).toThrow(RangeError);
  });
});

describe('math/money formatting, parsing, FX, and installments', () => {
  it('formats IDR, JPY, USD, SGD, EUR, and masked amounts', () => {
    expect(formatMoney(45_000, 'IDR')).toBe('Rp45.000');
    expect(formatMoney(0, 'IDR')).toBe('Rp0');
    expect(formatMoney(-125_000, 'IDR')).toBe('-Rp125.000');
    expect(formatMoney(12_500, 'IDR', { showPlusSign: true })).toBe('+Rp12.500');
    expect(formatMoney(1250, 'USD')).toBe('$12.50');
    expect(formatMoney(-1250, 'USD')).toBe('-$12.50');
    expect(formatMoney(500, 'JPY')).toBe('¥500');
    expect(formatMoney(10050, 'CHF')).toBe('CHF 100.50');
    expect(formatMoney(999_999, 'IDR', { masked: true })).toBe('••••••');
  });

  it('parses IDR and decimal currency inputs', () => {
    expect(parseMoneyInput('Rp 45.000', 'IDR')).toBe(45_000);
    expect(parseMoneyInput('-125000', 'IDR')).toBe(-125_000);
    expect(parseMoneyInput('$12.50', 'USD')).toBe(1250);
    expect(parseMoneyInput('.50', 'USD')).toBe(50);
    expect(parseMoneyInput('1,234.56', 'USD')).toBe(123456);
    expect(parseMoneyInput('12,5', 'USD')).toBe(1250);
    expect(parseMoneyInput('1,000', 'USD')).toBe(100_000);
    expect(() => parseMoneyInput('', 'IDR')).toThrow();
    expect(() => parseMoneyInput('abc', 'IDR')).toThrow();
    expect(() => parseMoneyInput('.', 'IDR')).toThrow();
    expect(() => parseMoneyInput('12.3456', 'USD')).toThrow();
  });

  it('converts FX using API rate or manual override precedence', () => {
    expect(FX_RATE_SCALE).toBe(100_000_000);
    expect(parseFxRateToScaled('16000')).toBe(1_600_000_000_000);
    expect(() => parseFxRateToScaled(0)).toThrow(RangeError);
    expect(
      convertFxMinor({
        amountMinor: 100,
        fromCurrency: 'USD',
        toCurrency: 'USD',
        apiRate: 1,
      }),
    ).toBe(100);
    expect(
      convertFxMinor({
        amountMinor: 1000, // $10.00
        fromCurrency: 'USD',
        toCurrency: 'IDR',
        apiRate: 16_000,
      }),
    ).toBe(160_000);
    expect(
      convertFxMinor({
        amountMinor: -1000,
        fromCurrency: 'USD',
        toCurrency: 'IDR',
        apiRate: 16_000,
        manualRateOverride: 15_500,
      }),
    ).toBe(-155_000);
    expect(
      convertFxMinor({
        amountMinor: 1,
        fromCurrency: 'USD',
        toCurrency: 'IDR',
        apiRate: 155.5,
      }),
    ).toBe(2);
    expect(
      convertFxMinor({
        amountMinor: 1,
        fromCurrency: 'USD',
        toCurrency: 'IDR',
        apiRate: 100,
      }),
    ).toBe(1);
    expect(
      convertFxMinor({
        amountMinor: 1,
        fromCurrency: 'USD',
        toCurrency: 'IDR',
        apiRate: 10,
      }),
    ).toBe(0);
    expect(() =>
      convertFxMinor({ amountMinor: 100, fromCurrency: 'USD', toCurrency: 'IDR' }),
    ).toThrow();
  });

  it('generates month-end clamped installment schedules', () => {
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsClamped('2024-01-31', 1)).toBe('2024-02-29');
    expect(() => addMonthsClamped('bad-date', 1)).toThrow();

    const schedule = calculateInstallmentSchedule(100_000, 3, '2026-01-31');
    expect(schedule).toEqual([
      { index: 1, totalInstallments: 3, dueDate: '2026-01-31', amountMinor: 33_334 },
      { index: 2, totalInstallments: 3, dueDate: '2026-02-28', amountMinor: 33_333 },
      { index: 3, totalInstallments: 3, dueDate: '2026-03-31', amountMinor: 33_333 },
    ]);
    expect(() => calculateInstallmentSchedule(0, 3, '2026-01-01')).toThrow(RangeError);
    expect(() => calculateInstallmentSchedule(1000, 0, '2026-01-01')).toThrow(RangeError);
  });
});

describe('math/calculator & math/uuid', () => {
  it('evaluates keypad arithmetic expressions with operator precedence', () => {
    expect(evaluateCalculatorExpression('')).toBe(0);
    expect(evaluateCalculatorExpression('25000 + 20000')).toBe(45_000);
    expect(evaluateCalculatorExpression('10000 + 5000 × 3 - 2000 ÷ 2')).toBe(24_000);
    expect(evaluateCalculatorExpression('-500 + 1500')).toBe(1000);
    expect(evaluateCalculatorExpression('+500 - 200')).toBe(300);
    expect(() => evaluateCalculatorExpression('10 + abc')).toThrow();
    expect(() => evaluateCalculatorExpression('+')).toThrow();
    expect(() => evaluateCalculatorExpression('10 +')).toThrow();
  });

  it('generates valid chronological UUIDv7 strings', () => {
    const a = generateUuidV7(1_700_000_000_000);
    const b = generateUuidV7(1_700_000_001_000);
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(a).toMatch(uuidRegex);
    expect(b).toMatch(uuidRegex);
    expect(b > a).toBe(true);
    expect(() => generateUuidV7(-1)).toThrow(RangeError);
  });
});
