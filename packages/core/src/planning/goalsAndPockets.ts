import { allocateExactShares } from '../math/rounding';
import type { BudgetBucket, TxType } from '../types/domain';

export interface EmergencyFundRecommendation {
  readonly monthsMultiplier: 3 | 6 | 12;
  readonly monthlyNeedsAvgMinor: number;
  readonly recommendedTargetMinor: number;
  readonly currentSavedMinor: number;
  readonly shortfallMinor: number;
  readonly progressPct: number;
  readonly monthsObserved: number;
}

export function calculateDynamicEmergencyFundTarget(params: {
  readonly transactions: ReadonlyArray<{
    readonly categoryId: string | null;
    readonly type: TxType;
    readonly baseAmountMinor: number;
    readonly occurredAt: string;
    readonly deletedAt?: string | null;
  }>;
  readonly categories: ReadonlyArray<{
    readonly id: string;
    readonly budgetBucket: BudgetBucket;
  }>;
  readonly monthsMultiplier: 3 | 6 | 12;
  readonly currentSavedMinor: number;
  readonly referenceMonthKey: string;
}): EmergencyFundRecommendation {
  const needsCategoryIds = new Set(
    params.categories.filter((c) => c.budgetBucket === 'needs').map((c) => c.id),
  );

  const refYear = Number.parseInt(params.referenceMonthKey.slice(0, 4), 10);
  const refMonth = Number.parseInt(params.referenceMonthKey.slice(5, 7), 10);
  const windowMonthKeys = new Set<string>();
  for (let offset = 0; offset < 3; offset += 1) {
    const d = new Date(Date.UTC(refYear, refMonth - 1 - offset, 1));
    windowMonthKeys.add(d.toISOString().slice(0, 7));
  }

  const totalsByMonth = new Map<string, number>();
  for (const tx of params.transactions) {
    if (tx.deletedAt || tx.type !== 'expense') continue;
    if (!tx.categoryId || !needsCategoryIds.has(tx.categoryId)) continue;
    const mKey = tx.occurredAt.slice(0, 7);
    if (!windowMonthKeys.has(mKey)) continue;
    totalsByMonth.set(mKey, (totalsByMonth.get(mKey) ?? 0) + tx.baseAmountMinor);
  }

  const monthsObserved = totalsByMonth.size;
  const totalNeedsMinor = Array.from(totalsByMonth.values()).reduce((sum, v) => sum + v, 0);
  const monthlyNeedsAvgMinor =
    monthsObserved > 0 ? Math.round(totalNeedsMinor / monthsObserved) : 0;

  const recommendedTargetMinor = monthlyNeedsAvgMinor * params.monthsMultiplier;
  const shortfallMinor = Math.max(0, recommendedTargetMinor - params.currentSavedMinor);
  const progressPct =
    recommendedTargetMinor > 0
      ? Math.min(100, Math.round((params.currentSavedMinor * 100) / recommendedTargetMinor))
      : params.currentSavedMinor > 0
        ? 100
        : 0;

  return {
    monthsMultiplier: params.monthsMultiplier,
    monthlyNeedsAvgMinor,
    recommendedTargetMinor,
    currentSavedMinor: params.currentSavedMinor,
    shortfallMinor,
    progressPct,
    monthsObserved,
  };
}

export interface AllocationPocketSpec {
  readonly id: string;
  readonly kind: 'zakat' | 'charity' | 'tax' | 'custom';
  readonly name: string;
  readonly percentageBps: number;
  readonly autoAllocateOnIncome: boolean;
  readonly isActive: boolean;
}

export interface PocketAllocationResult {
  readonly pocketId: string;
  readonly name: string;
  readonly kind: AllocationPocketSpec['kind'];
  readonly percentageBps: number;
  readonly allocatedMinor: number;
}

// Allocates Zakat (2.5% = 250 bps), Charity, or Tax exclusively on income transactions.
export function computeIncomePocketAllocations(params: {
  readonly txType: TxType;
  readonly amountMinor: number;
  readonly pockets: readonly AllocationPocketSpec[];
}): PocketAllocationResult[] {
  if (params.txType !== 'income' || params.amountMinor <= 0) {
    return [];
  }

  const active = params.pockets.filter(
    (p) => p.isActive && p.autoAllocateOnIncome && p.percentageBps > 0,
  );
  if (active.length === 0) {
    return [];
  }

  const totalBps = active.reduce((sum, p) => sum + p.percentageBps, 0);
  const cappedTotalBps = Math.min(10_000, totalBps);
  const totalAllocatableMinor = Math.round((params.amountMinor * cappedTotalBps) / 10_000);
  if (totalAllocatableMinor <= 0) {
    return [];
  }

  const exactShares = allocateExactShares(
    totalAllocatableMinor,
    active.map((p) => p.percentageBps),
  );

  return active.map((pocket, idx) => ({
    pocketId: pocket.id,
    name: pocket.name,
    kind: pocket.kind,
    percentageBps: pocket.percentageBps,
    allocatedMinor: exactShares[idx] ?? 0,
  }));
}

export type NetWorthTier = 'Beginner' | 'Builder' | 'Planner' | 'Strategist' | 'Master';

export function resolveNetWorthTier(netWorthMinor: number): NetWorthTier {
  if (netWorthMinor >= 1_000_000_000) return 'Master';
  if (netWorthMinor >= 250_000_000) return 'Strategist';
  if (netWorthMinor >= 50_000_000) return 'Planner';
  if (netWorthMinor >= 10_000_000) return 'Builder';
  return 'Beginner';
}

export interface GamificationUpdateResult {
  readonly enabled: boolean;
  readonly currentStreakDays: number;
  readonly longestStreakDays: number;
  readonly lastLoggedDate: string | null;
  readonly netWorthTier: NetWorthTier;
}

export function updateStreakAndNetWorthTier(params: {
  readonly enabled: boolean;
  readonly currentStreakDays: number;
  readonly longestStreakDays: number;
  readonly lastLoggedDate: string | null;
  readonly todayDate: string;
  readonly netWorthMinor: number;
}): GamificationUpdateResult {
  const tier = resolveNetWorthTier(params.netWorthMinor);
  if (!params.enabled) {
    return {
      enabled: false,
      currentStreakDays: params.currentStreakDays,
      longestStreakDays: params.longestStreakDays,
      lastLoggedDate: params.lastLoggedDate,
      netWorthTier: tier,
    };
  }

  if (params.lastLoggedDate === params.todayDate) {
    return {
      enabled: true,
      currentStreakDays: params.currentStreakDays,
      longestStreakDays: Math.max(params.longestStreakDays, params.currentStreakDays),
      lastLoggedDate: params.todayDate,
      netWorthTier: tier,
    };
  }

  let nextStreak = 1;
  if (params.lastLoggedDate) {
    const prevMs = Date.parse(`${params.lastLoggedDate}T00:00:00.000Z`);
    const todayMs = Date.parse(`${params.todayDate}T00:00:00.000Z`);
    const dayDiff = Math.round((todayMs - prevMs) / 86_400_000);
    if (dayDiff === 1) {
      nextStreak = params.currentStreakDays + 1;
    }
  }

  return {
    enabled: true,
    currentStreakDays: nextStreak,
    longestStreakDays: Math.max(params.longestStreakDays, nextStreak),
    lastLoggedDate: params.todayDate,
    netWorthTier: tier,
  };
}
