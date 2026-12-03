import { describe, expect, it } from 'vitest';
import { splitNestedCurrencyParts } from '../src';

describe('splitNestedCurrencyParts', () => {
  it('splits Indonesian Rupiah thousands tail cleanly', () => {
    expect(splitNestedCurrencyParts(12_450_000, 'IDR')).toEqual({
      sign: '',
      prefix: 'Rp',
      major: '12.450',
      tail: '.000',
    });

    expect(splitNestedCurrencyParts(-75_250, 'IDR')).toEqual({
      sign: '-',
      prefix: 'Rp',
      major: '75',
      tail: '.250',
    });
  });

  it('handles small amounts and zero without fabricating tail digits', () => {
    expect(splitNestedCurrencyParts(0, 'IDR')).toEqual({
      sign: '',
      prefix: 'Rp',
      major: '0',
      tail: '',
    });
    expect(splitNestedCurrencyParts(500, 'IDR')).toEqual({
      sign: '',
      prefix: 'Rp',
      major: '500',
      tail: '',
    });
  });

  it('splits decimal currencies like USD on fractional cents', () => {
    expect(splitNestedCurrencyParts(123_456, 'USD')).toEqual({
      sign: '',
      prefix: '$',
      major: '1,234',
      tail: '.56',
    });
  });
});
