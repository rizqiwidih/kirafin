export interface CoupleLoan {
  readonly id: string;
  readonly workspaceId: string;
  readonly lenderUserId: string;
  readonly borrowerUserId: string;
  readonly principalMinor: number;
  readonly remainingMinor: number;
  readonly dueDate: string | null;
  readonly note: string | null;
  readonly status: 'open' | 'settled';
}

export interface CoupleLoanPayment {
  readonly id: string;
  readonly loanId: string;
  readonly amountMinor: number;
  readonly paidAt: string;
  readonly transactionId: string | null;
}

export function applyLoanPayment(loan: CoupleLoan, paymentMinor: number): CoupleLoan {
  const remainingMinor = Math.max(0, loan.remainingMinor - Math.max(0, paymentMinor));
  return {
    ...loan,
    remainingMinor,
    status: remainingMinor === 0 ? 'settled' : loan.status,
  };
}

export function summarizeLoans(loans: readonly CoupleLoan[]): {
  openCount: number;
  outstandingMinor: number;
} {
  let openCount = 0;
  let outstandingMinor = 0;
  for (const loan of loans) {
    if (loan.status !== 'open' || loan.remainingMinor <= 0) continue;
    openCount += 1;
    outstandingMinor += loan.remainingMinor;
  }
  return { openCount, outstandingMinor };
}
