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
import * as entities from '../src/schemas/entities';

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

  it('accepts owner and member only', () => {
    expect(MemberRoleSchema.parse('owner')).toBe('owner');
    expect(MemberRoleSchema.parse('member')).toBe('member');
    expect(MemberRoleSchema.safeParse('admin').success).toBe(false);
    expect(MemberRoleSchema.safeParse('co_admin').success).toBe(false);
    expect(MemberRoleSchema.safeParse('child').success).toBe(false);
    expect(MemberRoleSchema.safeParse('viewer').success).toBe(false);
  });

  it('no longer exports child wallet assignments', () => {
    expect('ChildWalletAssignmentSchema' in entities).toBe(false);
  });

  it('validates workspace types, member roles, and all 5 personas', () => {
    expect(WorkspaceTypeSchema.options).toEqual(['personal', 'couple', 'family']);
    expect(MemberRoleSchema.options).toEqual(['owner', 'member']);
    expect(TonePersonaSchema.options).toEqual([
      'silly',
      'professional',
      'formal_brief',
      'casual_friendly',
      'toxic',
    ]);
  });
});
