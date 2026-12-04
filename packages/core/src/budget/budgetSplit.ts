export interface BudgetSplitInput {
  readonly incomeMinor: number;
  readonly paydayDay: number;
  readonly today: string;
  readonly timeZone?: string;
}

function daysBetween(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00Z`).getTime();
  const end = new Date(`${to}T00:00:00Z`).getTime();
  return Math.round((end - start) / 86_400_000);
}

function nextPayday(today: string, paydayDay: number): string {
  const current = new Date(`${today}T00:00:00Z`);
  const year = current.getUTCFullYear();
  const month = current.getUTCMonth();
  const candidate = new Date(Date.UTC(year, month, 1));
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  candidate.setUTCDate(Math.min(paydayDay, lastDay));
  if (candidate.toISOString().slice(0, 10) > today) {
    return candidate.toISOString().slice(0, 10);
  }
  const nextMonth = new Date(Date.UTC(year, month + 1, 1));
  const nextLastDay = new Date(Date.UTC(year, month + 2, 0)).getUTCDate();
  nextMonth.setUTCDate(Math.min(paydayDay, nextLastDay));
  return nextMonth.toISOString().slice(0, 10);
}

export function computeBudgetSplit(input: BudgetSplitInput): {
  needsMinor: number;
  wantsMinor: number;
  savingsMinor: number;
  dailySafeMinor: number;
  daysUntilPayday: number;
} {
  const needsMinor = Math.floor((input.incomeMinor * 50) / 100);
  const wantsMinor = Math.floor((input.incomeMinor * 30) / 100);
  const savingsMinor = input.incomeMinor - needsMinor - wantsMinor;
  const payday = nextPayday(input.today, input.paydayDay);
  const daysUntilPayday = daysBetween(input.today, payday);
  const safe = needsMinor + wantsMinor;
  const dailySafeMinor = daysUntilPayday > 0 ? Math.floor(safe / daysUntilPayday) : 0;

  return { needsMinor, wantsMinor, savingsMinor, dailySafeMinor, daysUntilPayday };
}
