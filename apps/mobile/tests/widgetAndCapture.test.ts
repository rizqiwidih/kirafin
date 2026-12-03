import { DEFAULT_BALANCE_MASK } from '@kirafin/core';
import { describe, expect, it } from 'vitest';
import { formatWidgetSafeToSpend } from '../src/services/widgetFormat';

describe('@kirafin/mobile Safe-to-Spend Android widget formatter', () => {
  it('masks Safe-to-Spend when privacy visibility is off and formats IDR when revealed', () => {
    const masked = formatWidgetSafeToSpend({
      workspaceName: 'Family',
      safeToSpendMinor: 125_000,
      currencyCode: 'IDR',
      daysRemaining: 14,
      isVisible: false,
      updatedAt: '2026-12-03T06:00:00Z',
    });
    expect(masked).toBe(DEFAULT_BALANCE_MASK);

    const revealed = formatWidgetSafeToSpend({
      workspaceName: 'Family',
      safeToSpendMinor: 125_000,
      currencyCode: 'IDR',
      daysRemaining: 14,
      isVisible: true,
      updatedAt: '2026-12-03T06:00:00Z',
    });
    expect(revealed).toBe('Rp125.000');
  });
});
