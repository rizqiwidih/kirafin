export interface CoupleSummaryInput {
  readonly goals: ReadonlyArray<{ targetMinor: number; savedMinor: number }>;
  readonly wallets: ReadonlyArray<{
    cachedBalanceMinor: number;
    includeInTotalBalance: boolean;
    isArchived?: boolean;
  }>;
  readonly cycleTransactions: ReadonlyArray<{ amountMinor: number; type: string }>;
}

export function coupleSummary(input: CoupleSummaryInput): {
  goalProgressPct: number;
  sharedTotalMinor: number;
  cycleSpendMinor: number;
} {
  let target = 0;
  let saved = 0;
  for (const goal of input.goals) {
    target += goal.targetMinor;
    saved += goal.savedMinor;
  }

  let sharedTotalMinor = 0;
  for (const wallet of input.wallets) {
    if (wallet.includeInTotalBalance && !wallet.isArchived) {
      sharedTotalMinor += wallet.cachedBalanceMinor;
    }
  }

  let cycleSpendMinor = 0;
  for (const tx of input.cycleTransactions) {
    if (tx.type === 'expense') {
      cycleSpendMinor += tx.amountMinor;
    }
  }

  return {
    goalProgressPct: target > 0 ? Math.round((saved / target) * 100) : 0,
    sharedTotalMinor,
    cycleSpendMinor,
  };
}
