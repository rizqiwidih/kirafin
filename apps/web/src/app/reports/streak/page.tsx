'use client';

import { streakFromDays } from '@kirafin/core';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createWebRepository } from '../../../db/repository';

const LOCAL_USER_ID = 'local-owner';

export default function StreakPage() {
  const [streak, setStreak] = useState({ current: 0, longest: 0, last: null as string | null });

  useEffect(() => {
    void (async () => {
      const repo = createWebRepository();
      const list = await repo.listWorkspaces();
      const target = list[0]?.id;
      if (!target) return;
      const transactions = await repo.listTransactions({
        workspaceId: target,
        role: 'owner',
        userId: LOCAL_USER_ID,
      });
      setStreak(
        streakFromDays(
          transactions.map((tx) => tx.occurredAt.slice(0, 10)),
          new Date().toISOString().slice(0, 10),
        ),
      );
    })();
  }, []);

  return (
    <main className="mx-auto flex max-w-lg flex-col gap-5 px-4 py-8 text-[var(--text-primary)]">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold tracking-tight">Streak</h1>
        <Link
          href="/reports"
          className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-control)] px-3 text-sm font-semibold"
        >
          Reports
        </Link>
      </div>

      {streak.longest === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">
          No streak yet. Log one transaction to start.
        </p>
      ) : (
        <section className="flex flex-col gap-1 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
          <span className="text-xs text-[var(--text-secondary)]">Current streak</span>
          <span className="text-3xl font-bold">{streak.current} days</span>
          <span className="text-xs text-[var(--text-secondary)]">Longest streak</span>
          <span className="text-3xl font-bold">{streak.longest} days</span>
          <span className="text-xs text-[var(--text-secondary)]">
            Last logged: {streak.last ?? 'none'}
          </span>
        </section>
      )}
    </main>
  );
}
