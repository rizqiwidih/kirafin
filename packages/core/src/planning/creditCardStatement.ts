export interface StatementTx {
  readonly id: string;
  readonly amountMinor: number;
  readonly occurredAt: string;
  readonly type: 'expense' | 'income' | 'transfer';
  readonly installmentGroupId: string | null;
  readonly walletId?: string;
  readonly counterpartyWalletId?: string | null;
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

export function minimumDueMinor(statementMinor: number, currencyCode = 'IDR'): number {
  // Floor is expressed in the currency's minor unit: Rp50k vs $50.
  const floor = currencyCode.toUpperCase() === 'IDR' ? 50_000 : 5_000;
  return Math.min(statementMinor, Math.max(Math.round(statementMinor * 0.05), floor));
}

export function buildStatement(input: {
  walletId: string;
  cycleKey: string;
  closingDay: number;
  dueDay: number;
  currencyCode?: string;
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
    if (tx.type === 'expense') {
      statementMinor += tx.amountMinor;
    } else if (tx.type === 'income') {
      statementMinor -= tx.amountMinor;
    } else if (tx.type === 'transfer') {
      if (tx.counterpartyWalletId === input.walletId) {
        // Transfer into the card: a payment that reduces the statement.
        statementMinor -= tx.amountMinor;
      } else if (tx.walletId === input.walletId) {
        // Transfer out of the card: a cash advance that increases the balance.
        statementMinor += tx.amountMinor;
      }
      // Unknown direction: ignore rather than guess.
    }
  }
  const normalized = Math.max(0, statementMinor);

  // dueDay is a day-of-month, not an offset: the due date is the first
  // occurrence strictly after the closing date.
  const dueMonth = input.dueDay > input.closingDay ? month : month + 1;
  const dueYear = year + Math.floor((dueMonth - 1) / 12);
  const dueMonthNormalized = ((dueMonth - 1) % 12) + 1;
  const dueDate = isoDate(dueYear, dueMonthNormalized, input.dueDay);

  return {
    walletId: input.walletId,
    cycleKey: input.cycleKey,
    statementMinor: normalized,
    minimumDueMinor: minimumDueMinor(normalized, input.currencyCode),
    closeDate,
    dueDate,
    paidAt: null,
    paymentTransactionId: null,
  };
}
