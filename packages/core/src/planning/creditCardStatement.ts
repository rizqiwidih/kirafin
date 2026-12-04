export interface StatementTx {
  readonly id: string;
  readonly amountMinor: number;
  readonly occurredAt: string;
  readonly type: 'expense' | 'income' | 'transfer';
  readonly installmentGroupId: string | null;
}

export interface CreditCardStatement {
  readonly walletId: string;
  readonly cycleKey: string;
  readonly statementMinor: number;
  readonly minimumDueMinor: number;
  readonly closeDate: string;
  readonly dueDate: string;
  readonly paidAt: string | null;
  readonly paymentTransactionId: string | null;
}

function isoDate(year: number, month: number, day: number): string {
  const clamped = new Date(Date.UTC(year, month - 1, 1));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  clamped.setUTCDate(Math.min(day, lastDay));
  return clamped.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function cycleBounds(
  year: number,
  month: number,
  closingDay: number,
): { openDate: string; closeDate: string; dueDate: string } {
  const closeDate = isoDate(year, month, closingDay);
  const previousMonth = month === 1 ? 12 : month - 1;
  const previousYear = month === 1 ? year - 1 : year;
  const openDate = addDays(isoDate(previousYear, previousMonth, closingDay), 1);
  return { openDate, closeDate, dueDate: addDays(closeDate, 10) };
}

export function minimumDueMinor(statementMinor: number): number {
  return Math.min(statementMinor, Math.max(Math.round(statementMinor * 0.05), 50_000));
}

export function buildStatement(input: {
  walletId: string;
  cycleKey: string;
  closingDay: number;
  dueDay: number;
  transactions: readonly StatementTx[];
}): CreditCardStatement {
  const [yearText, monthText] = input.cycleKey.split('-');
  const year = Number.parseInt(yearText ?? '0', 10);
  const month = Number.parseInt(monthText ?? '0', 10);
  const { openDate, closeDate } = cycleBounds(year, month, input.closingDay);

  let statementMinor = 0;
  for (const tx of input.transactions) {
    const day = tx.occurredAt.slice(0, 10);
    if (day < openDate || day > closeDate) continue;
    if (tx.type === 'expense') statementMinor += tx.amountMinor;
    if (tx.type === 'income') statementMinor -= tx.amountMinor;
  }
  const normalized = Math.max(0, statementMinor);

  return {
    walletId: input.walletId,
    cycleKey: input.cycleKey,
    statementMinor: normalized,
    minimumDueMinor: minimumDueMinor(normalized),
    closeDate,
    dueDate: addDays(closeDate, input.dueDay),
    paidAt: null,
    paymentTransactionId: null,
  };
}
