import { describe, expect, it } from 'vitest';
import { parseMoneyInputOrZero } from '../src/math/money';

describe('parseMoneyInputOrZero', () => {
  it('strips grouping separators', () => {
    expect(parseMoneyInputOrZero('850.000.000')).toBe(850_000_000);
    expect(parseMoneyInputOrZero('Rp 1 250 000')).toBe(1_250_000);
  });

  it('returns zero for empty or non-numeric input', () => {
    expect(parseMoneyInputOrZero('')).toBe(0);
    expect(parseMoneyInputOrZero('abc')).toBe(0);
  });
});
