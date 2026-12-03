import { DEFAULT_BALANCE_MASK, formatMoney } from '@kirafin/core';

export interface WidgetSnapshot {
  readonly workspaceName: string;
  readonly safeToSpendMinor: number;
  readonly currencyCode: string;
  readonly daysRemaining: number;
  readonly isVisible: boolean;
  readonly updatedAt: string;
}

export function formatWidgetSafeToSpend(snapshot: WidgetSnapshot): string {
  if (!snapshot.isVisible) {
    return DEFAULT_BALANCE_MASK;
  }
  return formatMoney(snapshot.safeToSpendMinor, snapshot.currencyCode);
}
