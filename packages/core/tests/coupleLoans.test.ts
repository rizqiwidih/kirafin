import { describe, expect, it } from 'vitest';
import { applyLoanPayment, summarizeLoans } from '../src/planning/coupleLoans';

const loan = {
  id: 'l1',
  workspaceId: 'w1',
  lenderUserId: 'u1',
  borrowerUserId: 'u2',
  principalMinor: 100_000,
  remainingMinor: 60_000,
  dueDate: null,
  note: null,
  status: 'open' as const,
};

describe('couple loans', () => {
  it('applies partial payments without going negative', () => {
    expect(applyLoanPayment(loan, 25_000).remainingMinor).toBe(35_000);
    expect(applyLoanPayment(loan, 60_000).status).toBe('settled');
    expect(applyLoanPayment(loan, 90_000).remainingMinor).toBe(0);
  });

  it('summarizes only open loans', () => {
    expect(
      summarizeLoans([
        { ...loan, remainingMinor: 20_000 },
        { ...loan, id: 'l2', remainingMinor: 0, status: 'settled' },
      ]).outstandingMinor,
    ).toBe(20_000);
    expect(summarizeLoans([]).openCount).toBe(0);
  });
});
