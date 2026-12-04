'use client';

import { coupleSummary, formatMoney } from '@kirafin/core';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createWebRepository } from '../../db/repository';

const LOCAL_USER_ID = 'local-owner';

export default function CoupleHubPage() {
  const [summary, setSummary] = useState({
    goalProgressPct: 0,
    sharedTotalMinor: 0,
    cycleSpendMinor: 0,
  });

  useEffect(() => {
    void (async () => {
      const repo = createWebRepository();
      const list = await repo.listWorkspaces();
      const target = list[0]?.id;
      if (!target) return;
      const [goals, wallets, transactions] = await Promise.all([
        repo.listGoals(target),
        repo.listWallets({ workspaceId: target, role: 'owner', userId: LOCAL_USER_ID }),
        repo.listTransactions({ workspaceId: target, role: 'owner', userId: LOCAL_USER_ID }),
      ]);
      setSummary(
        coupleSummary({
          goals: goals.map((goal) => ({
            targetMinor: goal.targetMinor,
            savedMinor: goal.savedMinor,
          })),
          wallets: wallets.map((wallet) => ({
            cachedBalanceMinor: wallet.cachedBalanceMinor,
            includeInTotalBalance: wallet.includeInTotalBalance,
          })),
          cycleTransactions: transactions.map((tx) => ({
            amountMinor: tx.amountMinor,
            type: tx.type,
          })),
        }),
      );
    })();
  }, []);

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8 text-[var(--text-primary)]">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold tracking-tight">Couple space</h1>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-control)] px-3 text-sm font-semibold"
        >
          Dashboard
        </Link>
      </div>

      <section className="flex flex-col gap-1 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
        <span className="text-xs text-[var(--text-secondary)]">Goal progress</span>
        <span className="text-3xl font-bold">{summary.goalProgressPct}%</span>
        <span className="text-xs text-[var(--text-secondary)]">
          Shared balance: {formatMoney(summary.sharedTotalMinor, 'IDR')}
        </span>
        <span className="text-xs text-[var(--text-secondary)]">
          Cycle spend: {formatMoney(summary.cycleSpendMinor, 'IDR')}
        </span>
      </section>

      <div className="flex flex-col gap-2">
        <Link
          href="/couple/loans"
          className="flex min-h-[44px] items-center rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-semibold"
        >
          Couple loans
        </Link>
        <Link
          href="/wallets"
          className="flex min-h-[44px] items-center rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-semibold"
        >
          Shared wallets
        </Link>
        <Link
          href="/reports"
          className="flex min-h-[44px] items-center rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-semibold"
        >
          Monthly review
        </Link>
      </div>
    </main>
  );
}
