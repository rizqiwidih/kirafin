import { describe, expect, it } from 'vitest';
import { buildStatement, cycleBounds, minimumDueMinor } from '../src/planning/creditCardStatement';

describe('credit card statements', () => {
  it('computes the minimum due with the floor and cap', () => {
    expect(minimumDueMinor(2_000_000)).toBe(100_000);
    expect(minimumDueMinor(600_000)).toBe(50_000);
    expect(minimumDueMinor(20_000)).toBe(20_000);
    // Non-IDR currencies use a smaller minor-unit floor (e.g. $50 in cents).
    expect(minimumDueMinor(20_000, 'USD')).toBe(5_000);
  });

  it('clamps a day-31 closing to the last day of february', () => {
    expect(cycleBounds(2027, 2, 31).closeDate).toBe('2027-02-28');
  });

  it('sums cycle expenses and subtracts payments', () => {
    const statement = buildStatement({
      walletId: 'w1',
      cycleKey: '2026-12',
      closingDay: 25,
      dueDay: 10,
      transactions: [
        {
          id: 't1',
          amountMinor: 500_000,
          occurredAt: '2026-12-10T10:00:00Z',
          type: 'expense',
          installmentGroupId: null,
        },
        {
          id: 't2',
          amountMinor: 100_000,
          occurredAt: '2026-12-12T10:00:00Z',
          type: 'income',
          installmentGroupId: null,
        },
        {
          id: 't4',
          amountMinor: 50_000,
          occurredAt: '2026-12-15T10:00:00Z',
          type: 'transfer',
          installmentGroupId: null,
          walletId: 'bank-1',
          counterpartyWalletId: 'w1',
        },
        {
          id: 't5',
          amountMinor: 20_000,
          occurredAt: '2026-12-16T10:00:00Z',
          type: 'transfer',
          installmentGroupId: null,
          walletId: 'w1',
          counterpartyWalletId: 'bank-1',
        },
        {
          id: 't6',
          amountMinor: 99_000,
          occurredAt: '2026-12-17T10:00:00Z',
          type: 'transfer',
          installmentGroupId: null,
        },
        {
          id: 't3',
          amountMinor: 900_000,
          occurredAt: '2026-11-01T10:00:00Z',
          type: 'expense',
          installmentGroupId: null,
        },
      ],
    });
    // 500k expense - 100k income - 50k payment + 20k cash advance;
    // the unknown-direction 99k transfer is ignored.
    expect(statement.statementMinor).toBe(370_000);
    // closing 25 Dec, due day 10 => 10 Jan of the following year.
    expect(statement.dueDate).toBe('2027-01-10');
  });

  it('places a same-month due date after closing and a later due day in the next month', () => {
    const earlyDue = buildStatement({
      walletId: 'w1',
      cycleKey: '2026-12',
      closingDay: 20,
      dueDay: 25,
      currencyCode: 'USD',
      transactions: [],
    });
    expect(earlyDue.dueDate).toBe('2026-12-25');
  });
});
