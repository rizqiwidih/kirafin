export interface ForecastRecurringRule {
  readonly id: string;
  readonly type: 'expense' | 'income' | 'transfer';
  readonly title: string;
  readonly amountMinor: number;
  readonly cadence: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';
  readonly nextRunDate: string;
  readonly isActive: boolean;
}

export interface ForecastBillItem {
  readonly id: string;
  readonly name: string;
  readonly amountMinor: number;
  readonly billingDay: number;
  readonly cadence: 'monthly' | 'quarterly' | 'yearly';
  readonly nextDueDate: string;
  readonly isActive: boolean;
}

export interface ForecastHistoricalTx {
  readonly type: 'expense' | 'income' | 'transfer' | 'adjustment';
  readonly baseAmountMinor: number;
  readonly occurredAt: string;
  readonly deletedAt?: string | null;
}

export interface ForecastDayPoint {
  readonly date: string;
  readonly projectedBalanceMinor: number;
  readonly scheduledDeltaMinor: number;
  readonly variableSpendEstimateMinor: number;
  readonly events: readonly string[];
}

export interface CashflowForecastResult {
  readonly points: readonly ForecastDayPoint[];
  readonly endBalanceMinor: number;
  readonly lowestBalanceMinor: number;
  readonly firstDeficitDate: string | null;
  readonly dailyVariableSpendAvgMinor: number;
}

function addDaysUtc(isoDate: string, days: number): string {
  const parsed = new Date(`${isoDate}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

function daysBetweenDates(startDate: string, endDate: string): number {
  const startMs = Date.parse(`${startDate}T00:00:00.000Z`);
  const endMs = Date.parse(`${endDate}T00:00:00.000Z`);
  return Math.max(0, Math.round((endMs - startMs) / 86_400_000));
}

function ruleMatchesDate(rule: ForecastRecurringRule, targetDate: string): boolean {
  if (!rule.isActive) return false;
  if (targetDate < rule.nextRunDate) return false;
  const diff = daysBetweenDates(rule.nextRunDate, targetDate);

  if (rule.cadence === 'daily') return true;
  if (rule.cadence === 'weekly') return diff % 7 === 0;
  if (rule.cadence === 'biweekly') return diff % 14 === 0;
  if (rule.cadence === 'monthly') {
    const targetDay = Number.parseInt(targetDate.slice(8, 10), 10);
    const runDay = Number.parseInt(rule.nextRunDate.slice(8, 10), 10);
    return targetDay === runDay;
  }
  return targetDate.slice(5, 10) === rule.nextRunDate.slice(5, 10);
}

export function buildCashflowForecast(params: {
  readonly startDate: string;
  readonly endDate: string;
  readonly openingLiquidMinor: number;
  readonly historicalTransactions: readonly ForecastHistoricalTx[];
  readonly recurringRules?: readonly ForecastRecurringRule[];
  readonly bills?: readonly ForecastBillItem[];
  readonly trailingDaysWindow?: number;
}): CashflowForecastResult {
  const windowDays = params.trailingDaysWindow ?? 30;
  const windowStart = addDaysUtc(params.startDate, -windowDays);

  const trailingExpenses = params.historicalTransactions
    .filter(
      (tx) =>
        !tx.deletedAt &&
        tx.type === 'expense' &&
        tx.occurredAt.slice(0, 10) >= windowStart &&
        tx.occurredAt.slice(0, 10) <= params.startDate,
    )
    .reduce((sum, tx) => sum + tx.baseAmountMinor, 0);

  const dailyVariableSpendAvgMinor =
    trailingExpenses > 0 ? Math.round(trailingExpenses / windowDays) : 0;

  const totalDays = Math.min(90, daysBetweenDates(params.startDate, params.endDate));
  const recurring = params.recurringRules ?? [];
  const bills = params.bills ?? [];

  const points: ForecastDayPoint[] = [];
  let runningMinor = params.openingLiquidMinor;
  let lowestBalanceMinor = runningMinor;
  let firstDeficitDate: string | null = runningMinor < 0 ? params.startDate : null;

  for (let offset = 0; offset <= totalDays; offset += 1) {
    const currentDate = addDaysUtc(params.startDate, offset);
    let scheduledDeltaMinor = 0;
    const events: string[] = [];

    if (offset > 0) {
      for (const rule of recurring) {
        if (!ruleMatchesDate(rule, currentDate)) continue;
        if (rule.type === 'income') {
          scheduledDeltaMinor += rule.amountMinor;
          events.push(`+${rule.title}`);
        } else if (rule.type === 'expense') {
          scheduledDeltaMinor -= rule.amountMinor;
          events.push(`-${rule.title}`);
        }
      }

      for (const bill of bills) {
        if (!bill.isActive) continue;
        if (bill.nextDueDate === currentDate) {
          scheduledDeltaMinor -= bill.amountMinor;
          events.push(`Bill: ${bill.name}`);
        }
      }
    }

    const variableOutflow = offset > 0 ? dailyVariableSpendAvgMinor : 0;
    runningMinor = runningMinor + scheduledDeltaMinor - variableOutflow;

    if (runningMinor < lowestBalanceMinor) {
      lowestBalanceMinor = runningMinor;
    }
    if (firstDeficitDate === null && runningMinor < 0) {
      firstDeficitDate = currentDate;
    }

    points.push({
      date: currentDate,
      projectedBalanceMinor: runningMinor,
      scheduledDeltaMinor,
      variableSpendEstimateMinor: variableOutflow,
      events,
    });
  }

  return {
    points,
    endBalanceMinor: runningMinor,
    lowestBalanceMinor,
    firstDeficitDate,
    dailyVariableSpendAvgMinor,
  };
}
