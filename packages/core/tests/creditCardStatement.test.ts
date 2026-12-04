import { describe, expect, it } from 'vitest';
import { buildStatement, cycleBounds, minimumDueMinor } from '../src/planning/creditCardStatement';

describe('credit card statements', () => {
  it('computes the minimum due with the floor and cap', () => {
    expect(minimumDueMinor(2_000_000)).toBe(100_000);
    expect(minimumDueMinor(600_000)).toBe(50_000);
    expect(minimumDueMinor(20_000)).toBe(20_000);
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
          id: 't3',
          amountMinor: 900_000,
          occurredAt: '2026-11-01T10:00:00Z',
          type: 'expense',
          installmentGroupId: null,
        },
      ],
    });
    expect(statement.statementMinor).toBe(400_000);
    expect(statement.dueDate).toBe('2027-01-04');
  });
});
