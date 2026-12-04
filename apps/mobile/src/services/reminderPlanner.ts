import {
  formatDynamicCopy,
  formatMoney,
  getLocalDateParts,
  type Locale,
  type TonePersona,
  type WalletType,
} from '@kirafin/core';

export interface ReminderPlanItem {
  readonly identifier: string;
  readonly triggerType:
    | 'bill_h1'
    | 'budget_80'
    | 'credit_h3'
    | 'debt_due'
    | 'investment_monthly'
    | 'weekly_summary';
  readonly title: string;
  readonly body: string;
  readonly fireAtIso: string;
  readonly cycleAlertKey?: string;
}

export interface PlanScheduledRemindersInput {
  readonly referenceIsoUtc: string;
  readonly cycleKey: string;
  readonly cycleStartDate: string;
  readonly cycleEndDate: string;
  readonly locale: Locale;
  readonly tonePersona: TonePersona;
  readonly remindRecurringBillsH1: boolean;
  readonly remindBudget80Pct: boolean;
  readonly remindCreditDueH3: boolean;
  readonly remindDebts: boolean;
  readonly remindInvestments: boolean;
  readonly remindWeeklySummary: boolean;
  readonly showAmountInReminderNotif: boolean;
  readonly sentBudgetAlertKeys?: readonly string[];
  readonly bills: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly amountMinor: number;
    readonly nextDueDate: string;
    readonly isActive: boolean;
  }>;
  readonly wallets: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly type: WalletType;
    readonly currencyCode: string;
    readonly cachedBalanceMinor: number;
    readonly dueDay: number | null;
    readonly isArchived: boolean;
    readonly deletedAt: string | null;
  }>;
  readonly budgets: ReadonlyArray<{
    readonly id: string;
    readonly categoryId: string | null;
    readonly categoryName: string;
    readonly limitMinor: number;
    readonly alertThresholdPct: number;
  }>;
  readonly debts?: ReadonlyArray<{
    readonly id: string;
    readonly personName: string;
    readonly remainingMinor: number;
    readonly dueDate: string | null;
    readonly kind: string;
    readonly isSettled: boolean;
  }>;
  readonly holdings?: ReadonlyArray<{
    readonly id: string;
    readonly displayName: string;
    readonly symbol: string;
  }>;
  readonly transactions: ReadonlyArray<{
    readonly type: string;
    readonly categoryId: string | null;
    readonly baseAmountMinor: number;
    readonly occurredAt: string;
    readonly deletedAt: string | null;
  }>;
}

function addDaysUtc(isoDate: string, deltaDays: number): string {
  const [yStr, mStr, dStr] = isoDate.split('-');
  const y = Number.parseInt(yStr ?? '2026', 10);
  const m = Number.parseInt(mStr ?? '1', 10) - 1;
  const d = Number.parseInt(dStr ?? '1', 10);
  const dt = new Date(Date.UTC(y, m, d + deltaDays, 2, 0, 0));
  return dt.toISOString();
}

function clampDueDateForMonth(year: number, monthIndex0: number, dueDay: number): string {
  const lastDay = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const day = Math.min(dueDay, lastDay);
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function computeNextDueDateFromDay(todayDate: string, dueDay: number): string {
  const [yStr, mStr, dStr] = todayDate.split('-');
  const year = Number.parseInt(yStr ?? '2026', 10);
  const monthIdx = Number.parseInt(mStr ?? '1', 10) - 1;
  const todayDay = Number.parseInt(dStr ?? '1', 10);
  const thisMonthCandidate = clampDueDateForMonth(year, monthIdx, dueDay);
  if (dueDay >= todayDay) {
    return thisMonthCandidate;
  }
  const nextMonthDt = new Date(Date.UTC(year, monthIdx + 1, 1));
  return clampDueDateForMonth(nextMonthDt.getUTCFullYear(), nextMonthDt.getUTCMonth(), dueDay);
}

export function planScheduledReminders(
  input: PlanScheduledRemindersInput,
): readonly ReminderPlanItem[] {
  const planned: ReminderPlanItem[] = [];
  const todayDate = input.referenceIsoUtc.slice(0, 10);
  const sentKeys = new Set(input.sentBudgetAlertKeys ?? []);

  if (input.remindRecurringBillsH1) {
    for (const bill of input.bills) {
      if (!bill.isActive) continue;
      const fireIso = addDaysUtc(bill.nextDueDate, -1);
      if (fireIso.slice(0, 10) < todayDate) continue;
      const amountSuffix = input.showAmountInReminderNotif
        ? ` (${formatMoney(bill.amountMinor, 'IDR')})`
        : '';
      planned.push({
        identifier: `kirafin-reminder-bill-${bill.id}`,
        triggerType: 'bill_h1',
        title: input.locale === 'id' ? 'Tagihan Besok' : 'Bill Due Tomorrow',
        body: formatDynamicCopy('reminder_bill_tomorrow', {
          locale: input.locale,
          tone: input.tonePersona,
          params: { name: bill.name, amountSuffix },
        }),
        fireAtIso: fireIso,
      });
    }
  }

  if (input.remindBudget80Pct) {
    for (const budget of input.budgets) {
      if (budget.limitMinor <= 0) continue;
      const cycleAlertKey = `${input.cycleKey}:${budget.id}`;
      if (sentKeys.has(cycleAlertKey)) continue;

      const spentMinor = input.transactions
        .filter(
          (tx) =>
            !tx.deletedAt &&
            tx.type === 'expense' &&
            getLocalDateParts(tx.occurredAt).isoDate >= input.cycleStartDate &&
            getLocalDateParts(tx.occurredAt).isoDate <= input.cycleEndDate &&
            (budget.categoryId === null || tx.categoryId === budget.categoryId),
        )
        .reduce((sum, tx) => sum + tx.baseAmountMinor, 0);

      const pct = Math.round((spentMinor * 100) / budget.limitMinor);
      const threshold = budget.alertThresholdPct || 80;
      if (pct >= threshold) {
        const amountSuffix = input.showAmountInReminderNotif
          ? ` (${formatMoney(spentMinor, 'IDR')} / ${formatMoney(budget.limitMinor, 'IDR')})`
          : '';
        planned.push({
          identifier: `kirafin-reminder-budget-${budget.id}-${input.cycleKey}`,
          triggerType: 'budget_80',
          title: input.locale === 'id' ? 'Peringatan Anggaran' : 'Budget Alert',
          body: formatDynamicCopy('reminder_budget_80', {
            locale: input.locale,
            tone: input.tonePersona,
            params: { category: budget.categoryName, pct, amountSuffix },
          }),
          fireAtIso: new Date(Date.now() + 5_000).toISOString(),
          cycleAlertKey,
        });
      }
    }
  }

  if (input.remindCreditDueH3) {
    for (const wallet of input.wallets) {
      if (wallet.deletedAt || wallet.isArchived) continue;
      if ((wallet.type !== 'credit_card' && wallet.type !== 'paylater') || !wallet.dueDay) {
        continue;
      }
      const nextDueDate = computeNextDueDateFromDay(todayDate, wallet.dueDay);
      const fireIso = addDaysUtc(nextDueDate, -3);
      if (fireIso.slice(0, 10) < todayDate) continue;
      const amountSuffix =
        input.showAmountInReminderNotif && wallet.cachedBalanceMinor !== 0
          ? ` (${formatMoney(Math.abs(wallet.cachedBalanceMinor), wallet.currencyCode)})`
          : '';
      planned.push({
        identifier: `kirafin-reminder-credit-${wallet.id}-${nextDueDate}`,
        triggerType: 'credit_h3',
        title: input.locale === 'id' ? 'Jatuh Tempo Kartu' : 'Card Due in 3 Days',
        body: formatDynamicCopy('reminder_credit_due_h3', {
          locale: input.locale,
          tone: input.tonePersona,
          params: { wallet: wallet.name, days: 3, amountSuffix },
        }),
        fireAtIso: fireIso,
      });
    }
  }

  if (input.remindDebts) {
    for (const debt of input.debts ?? []) {
      if (debt.isSettled || !debt.dueDate) continue;
      for (const delta of [-1, 1]) {
        const fireIso = addDaysUtc(debt.dueDate, delta);
        if (fireIso.slice(0, 10) < todayDate) continue;
        const amountSuffix = input.showAmountInReminderNotif
          ? ` (${formatMoney(debt.remainingMinor, 'IDR')})`
          : '';
        planned.push({
          identifier: `kirafin-reminder-debt-${debt.id}-${delta}`,
          triggerType: 'debt_due',
          title:
            delta < 0
              ? input.locale === 'id'
                ? 'Utang Jatuh Tempo Besok'
                : 'Debt Due Tomorrow'
              : input.locale === 'id'
                ? 'Pembayaran Terlambat'
                : 'Payment Overdue',
          body:
            input.locale === 'id'
              ? `${debt.personName}${amountSuffix} ${delta < 0 ? 'jatuh tempo besok.' : 'sudah lewat jatuh tempo.'}`
              : `${debt.personName}${amountSuffix} is ${delta < 0 ? 'due tomorrow.' : 'overdue.'}`,
          fireAtIso: fireIso,
        });
      }
    }
  }

  if (input.remindInvestments && (input.holdings ?? []).length > 0) {
    const now = new Date(input.referenceIsoUtc);
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 2, 0, 0));
    const names = (input.holdings ?? [])
      .slice(0, 3)
      .map((h) => h.displayName)
      .join(', ');
    planned.push({
      identifier: `kirafin-reminder-investment-${nextMonth.toISOString().slice(0, 7)}`,
      triggerType: 'investment_monthly',
      title: input.locale === 'id' ? 'Pengingat Investasi Bulanan' : 'Monthly Investment Reminder',
      body:
        input.locale === 'id'
          ? `Waktunya cek DCA: ${names}.`
          : `Time to review your DCA: ${names}.`,
      fireAtIso: nextMonth.toISOString(),
    });
  }

  if (input.remindWeeklySummary) {
    const now = new Date(input.referenceIsoUtc);
    const day = now.getUTCDay();
    const daysUntilMonday = (8 - day) % 7 || 7;
    const nextMonday = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + daysUntilMonday,
        0,
        0,
        0,
      ),
    );
    const weekStart = addDaysUtc(input.referenceIsoUtc.slice(0, 10), -6).slice(0, 10);
    const weekIncome = input.transactions
      .filter(
        (tx) =>
          !tx.deletedAt &&
          tx.type === 'income' &&
          getLocalDateParts(tx.occurredAt).isoDate >= weekStart,
      )
      .reduce((sum, tx) => sum + tx.baseAmountMinor, 0);
    const weekExpense = input.transactions
      .filter(
        (tx) =>
          !tx.deletedAt &&
          tx.type === 'expense' &&
          getLocalDateParts(tx.occurredAt).isoDate >= weekStart,
      )
      .reduce((sum, tx) => sum + tx.baseAmountMinor, 0);
    planned.push({
      identifier: `kirafin-reminder-weekly-${nextMonday.toISOString().slice(0, 10)}`,
      triggerType: 'weekly_summary',
      title: input.locale === 'id' ? 'Ringkasan Mingguan' : 'Weekly Summary',
      body:
        input.locale === 'id'
          ? `Masuk ${formatMoney(weekIncome, 'IDR')}, keluar ${formatMoney(weekExpense, 'IDR')} dalam 7 hari terakhir.`
          : `In ${formatMoney(weekIncome, 'IDR')}, out ${formatMoney(weekExpense, 'IDR')} in the last 7 days.`,
      fireAtIso: nextMonday.toISOString(),
    });
  }

  return planned;
}
