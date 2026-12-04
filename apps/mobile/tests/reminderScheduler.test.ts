import { describe, expect, it } from 'vitest';
import { planScheduledReminders } from '../src/services/reminderPlanner';

describe('OS reminder scheduler planner', () => {
  const baseInput = {
    referenceIsoUtc: '2026-12-03T08:00:00.000Z',
    cycleKey: '2026-12',
    cycleStartDate: '2026-12-01',
    cycleEndDate: '2026-12-31',
    locale: 'id' as const,
    tonePersona: 'professional' as const,
    remindRecurringBillsH1: true,
    remindBudget80Pct: true,
    remindCreditDueH3: true,
    showAmountInReminderNotif: false,
    bills: [
      {
        id: 'bill-wifi',
        name: 'Internet WiFi',
        amountMinor: 350_000,
        nextDueDate: '2026-12-10',
        isActive: true,
      },
    ],
    wallets: [
      {
        id: 'wallet-cc',
        name: 'BCA Card',
        type: 'credit_card' as const,
        currencyCode: 'IDR',
        cachedBalanceMinor: -1_250_000,
        dueDay: 15,
        isArchived: false,
        deletedAt: null,
      },
    ],
    budgets: [
      {
        id: 'budget-food',
        categoryId: 'cat-food',
        categoryName: 'Food & Drink',
        limitMinor: 1_000_000,
        alertThresholdPct: 80,
      },
    ],
    transactions: [
      {
        type: 'expense',
        categoryId: 'cat-food',
        baseAmountMinor: 850_000,
        occurredAt: '2026-12-03T06:00:00.000Z',
        deletedAt: null,
      },
    ],
    remindDebts: false,
    remindInvestments: false,
    remindWeeklySummary: false,
  };

  it('schedules H-1 bill, 80% budget, and H-3 credit card reminders with lockscreen amounts masked by default', () => {
    const items = planScheduledReminders(baseInput);
    expect(items).toHaveLength(3);

    const billItem = items.find((i) => i.triggerType === 'bill_h1');
    const budgetItem = items.find((i) => i.triggerType === 'budget_80');
    const creditItem = items.find((i) => i.triggerType === 'credit_h3');

    expect(billItem?.fireAtIso.slice(0, 10)).toBe('2026-12-09');
    expect(creditItem?.fireAtIso.slice(0, 10)).toBe('2026-12-12');
    expect(budgetItem?.cycleAlertKey).toBe('2026-12:budget-food');

    for (const item of items) {
      expect(item.body).not.toContain('350.000');
      expect(item.body).not.toContain('850.000');
      expect(item.body).not.toContain('1.250.000');
    }
  });

  it('includes amounts when showAmountInReminderNotif is explicitly enabled and suppresses duplicate budget alert in same cycle', () => {
    const items = planScheduledReminders({
      ...baseInput,
      showAmountInReminderNotif: true,
      sentBudgetAlertKeys: ['2026-12:budget-food'],
    });
    expect(items).toHaveLength(2);
    expect(items.find((i) => i.triggerType === 'bill_h1')?.body).toContain('350.000');
    expect(items.find((i) => i.triggerType === 'credit_h3')?.body).toContain('1.250.000');
    expect(items.find((i) => i.triggerType === 'budget_80')).toBeUndefined();
  });
});
