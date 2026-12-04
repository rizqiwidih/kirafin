'use client';

import {
  calculateDynamicEmergencyFundTarget,
  DEFAULT_BALANCE_MASK,
  formatMoney,
} from '@kirafin/core';
import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { createWebRepository } from '../../db/repository';
import { type AllocationPocketRecord, type GoalRecord, getWebDb } from '../../db/schema';

export default function WebPlanningPage() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [efMonths, setEfMonths] = useState<3 | 6 | 12>(6);
  const [efTargetMinor, setEfTargetMinor] = useState(0);
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [pockets, setPockets] = useState<AllocationPocketRecord[]>([]);

  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('15000000');
  const [pocketName, setPocketName] = useState('Zakat 2.5%');
  const [pocketBps, setPocketBps] = useState('250');

  const loadData = useCallback(async () => {
    const repo = createWebRepository();
    const ws = (await repo.listWorkspaces())[0];
    if (!ws) return;
    setWorkspaceId(ws.id);
    const db = getWebDb();
    const [wsGoals, wsPockets, txs, cats] = await Promise.all([
      repo.listGoals(ws.id),
      repo.listAllocationPockets(ws.id),
      repo.listTransactions({ workspaceId: ws.id, role: 'owner', userId: 'local-owner' }),
      db.categories.where('workspaceId').equals(ws.id).toArray(),
    ]);
    setGoals(wsGoals);
    setPockets(wsPockets);

    const ef = calculateDynamicEmergencyFundTarget({
      transactions: txs,
      categories: cats,
      monthsMultiplier: efMonths,
      currentSavedMinor: wsGoals
        .filter((g) => g.isEmergencyFund)
        .reduce((s, g) => s + g.savedMinor, 0),
      referenceMonthKey: new Date().toISOString().slice(0, 7),
    });
    setEfTargetMinor(ef.recommendedTargetMinor);
  }, [efMonths]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleAddGoal(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !goalName.trim()) return;
    const repo = createWebRepository();
    await repo.upsertGoalWithOutbox({
      workspaceId,
      name: goalName,
      targetMinor: Number.parseInt(goalTarget.replace(/[^0-9]/g, ''), 10) || 1_000_000,
      savedMinor: 0,
      isEmergencyFund: goalName.toLowerCase().includes('emergency'),
    });
    setGoalName('');
    await loadData();
  }

  async function handleAddPocket(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !pocketName.trim()) return;
    const repo = createWebRepository();
    await repo.upsertAllocationPocketWithOutbox({
      workspaceId,
      kind: 'zakat',
      name: pocketName,
      percentageBps: Number.parseInt(pocketBps.replace(/[^0-9]/g, ''), 10) || 250,
    });
    await loadData();
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div>
            <p className="font-serif-accent text-lg text-[var(--accent-text)]">
              Small steps, long horizon.
            </p>
            <h1 className="text-lg font-bold">Planning: Goals, Emergency Fund & Pockets</h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIsVisible((v) => !v)}
              className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
            >
              {isVisible ? 'Hide Numbers' : 'Show Numbers'}
            </button>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-[1200px] gap-5 px-5 py-6 sm:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
          <h2 className="text-base font-bold">Dynamic Emergency Fund ({efMonths}x Needs)</h2>
          <p className="tabular-nums text-2xl font-bold">
            {isVisible ? formatMoney(efTargetMinor, 'IDR') : DEFAULT_BALANCE_MASK}
          </p>
          <div className="flex gap-2">
            {([3, 6, 12] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setEfMonths(m)}
                className={`min-h-[44px] cursor-pointer rounded-[16px] border px-4 text-sm font-semibold ${
                  efMonths === m
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border-[var(--border-control)] bg-[var(--surface-elevated)]'
                }`}
              >
                {m}x
              </button>
            ))}
          </div>
          <form onSubmit={(e) => void handleAddGoal(e)} className="mt-2 flex flex-col gap-2">
            <input
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              placeholder="Goal name (e.g. Emergency Fund)"
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
            />
            <input
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
              placeholder="Target amount (IDR)"
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
            >
              Add Goal
            </button>
          </form>
          {goals.map((g) => (
            <p key={g.id} className="text-xs text-[var(--text-secondary)]">
              {g.name}: {isVisible ? formatMoney(g.targetMinor, 'IDR') : DEFAULT_BALANCE_MASK}
            </p>
          ))}
        </section>

        <section className="flex flex-col gap-3 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
          <h2 className="text-base font-bold">Zakat, Charity & Tax Pockets</h2>
          <form onSubmit={(e) => void handleAddPocket(e)} className="flex flex-col gap-2">
            <input
              value={pocketName}
              onChange={(e) => setPocketName(e.target.value)}
              placeholder="Pocket name"
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
            />
            <input
              value={pocketBps}
              onChange={(e) => setPocketBps(e.target.value)}
              placeholder="Rate in bps (250 = 2.5%)"
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
            >
              Save Allocation Pocket
            </button>
          </form>
          {pockets.map((p) => (
            <p key={p.id} className="text-xs text-[var(--text-secondary)]">
              {p.name} ({(p.percentageBps / 100).toFixed(2)}% on income)
            </p>
          ))}
        </section>
      </main>
    </div>
  );
}
