import { describe, expect, it } from 'vitest';
import {
  CURRENCY_EXPONENTS,
  DEFAULT_BALANCE_MASK,
  DEFAULT_CURRENCY_CODE,
  DEFAULT_PAYDAY_DAY,
  getCurrencyExponent,
  MemberRoleSchema,
  TonePersonaSchema,
  WorkspaceTypeSchema,
} from '../src/index';

describe('@kirafin/core domain constants', () => {
  it('defines zero-decimal minor units for IDR and JPY and 2 decimals for USD/SGD', () => {
    expect(CURRENCY_EXPONENTS.IDR).toBe(0);
    expect(CURRENCY_EXPONENTS.JPY).toBe(0);
    expect(getCurrencyExponent('idr')).toBe(0);
    expect(getCurrencyExponent('USD')).toBe(2);
    expect(getCurrencyExponent('SGD')).toBe(2);
    expect(getCurrencyExponent('UNKNOWN')).toBe(2);
  });

  it('locks ADR defaults for currency, payday, and masked balance', () => {
    expect(DEFAULT_CURRENCY_CODE).toBe('IDR');
    expect(DEFAULT_PAYDAY_DAY).toBe(1);
    expect(DEFAULT_BALANCE_MASK).toBe('••••••');
  });

  it('validates workspace types, member roles, and all 5 personas', () => {
    expect(WorkspaceTypeSchema.options).toEqual(['personal', 'couple', 'family']);
    expect(MemberRoleSchema.options).toEqual(['admin', 'co_admin', 'child', 'viewer']);
    expect(TonePersonaSchema.options).toEqual([
      'silly',
      'professional',
      'formal_brief',
      'casual_friendly',
      'toxic',
    ]);
  });
});
