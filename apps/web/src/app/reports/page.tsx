'use client';

import {
  buildCashflowForecast,
  calculateFinancialHealthScore,
  DEFAULT_BALANCE_MASK,
  detectLatteFactorAndAnomalies,
  formatMoney,
  getPaydayCycleBounds,
} from '@kirafin/core';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createWebRepository } from '../../db/repository';
import { getWebDb } from '../../db/schema';

export default function WebReportsPage() {
  const [isVisible, setIsVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [healthScore, setHealthScore] = useState(0);
  const [breakdownText, setBreakdownText] = useState('');
  const [projectedEndMinor, setProjectedEndMinor] = useState(0);
  const [firstDeficitDate, setFirstDeficitDate] = useState<string | null>(null);
  const [leaksMinor, setLeaksMinor] = useState(0);

  useEffect(() => {
    async function compute() {
      setLoading(true);
      const repo = createWebRepository();
      const ws = (await repo.listWorkspaces())[0];
      if (!ws) {
        setLoading(false);
        return;
      }
      const db = getWebDb();
      const today = new Date().toISOString().slice(0, 10);
      const cycle = getPaydayCycleBounds({
        referenceIsoUtc: new Date().toISOString(),
        paydayDay: ws.paydayDay,
      });
      const [wallets, txs, bills] = await Promise.all([
        repo.listWallets({ workspaceId: ws.id, role: 'owner', userId: 'local-owner' }),
        repo.listTransactions({ workspaceId: ws.id, role: 'owner', userId: 'local-owner' }),
        repo.listBills(ws.id),
      ]);
      const budgets = await db.budgets.where('workspaceId').equals(ws.id).toArray();

      const liquidMinor = wallets
        .filter((w) => w.type !== 'credit_card')
        .reduce((s, w) => s + w.cachedBalanceMinor, 0);

      const forecast = buildCashflowForecast({
        startDate: today,
        endDate: cycle.endDate,
        openingLiquidMinor: liquidMinor,
        historicalTransactions: txs,
        bills,
      });
      setProjectedEndMinor(forecast.endBalanceMinor);
      setFirstDeficitDate(forecast.firstDeficitDate);

      const monthKey = today.slice(0, 7);
      const monthIncome = txs
        .filter((t) => t.type === 'income' && t.occurredAt.slice(0, 7) === monthKey)
        .reduce((s, t) => s + t.baseAmountMinor, 0);
      const monthExpense = txs
        .filter((t) => t.type === 'expense' && t.occurredAt.slice(0, 7) === monthKey)
        .reduce((s, t) => s + t.baseAmountMinor, 0);

      const score = calculateFinancialHealthScore({
        monthlyIncomeMinor: monthIncome,
        monthlyExpenseMinor: monthExpense,
        budgetsWithSpend: budgets.map((b) => ({
          limitMinor: b.limitMinor,
          spentMinor: monthExpense,
        })),
        emergencySavedMinor: 0,
        monthlyNeedsMinor: monthExpense,
        monthlyDebtPaymentMinor: 0,
      });
      setHealthScore(score.totalScore);
      setBreakdownText(
        `Savings ${score.savingsRateScore}/30 | Budget ${score.budgetAdherenceScore}/25 | EF ${score.emergencyFundScore}/25 | DTI ${score.debtToIncomeScore}/20`,
      );

      const leaks = detectLatteFactorAndAnomalies({
        referenceMonthKey: monthKey,
        transactions: txs,
      });
      setLeaksMinor(leaks.totalLeakMinor);
      setLoading(false);
    }
    void compute();
  }, []);

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-[1024px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <h1 className="text-lg font-bold">Reports, Forecast & Health Score</h1>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIsVisible((v) => !v)}
              className="min-h-[44px] cursor-pointer rounded-[8px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
            >
              {isVisible ? 'Hide Numbers' : 'Show Numbers'}
            </button>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto grid max-w-[1024px] gap-5 px-4 py-6 sm:grid-cols-2 sm:px-6">
        {loading ? (
          <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 text-sm">
            Calculating analytics...
          </section>
        ) : (
          <>
            <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
              <h2 className="text-sm font-semibold text-[var(--text-secondary)]">
                Financial Health Score
              </h2>
              <p className="mt-2 text-3xl font-bold">{healthScore} / 100</p>
              <p className="mt-2 text-xs text-[var(--text-muted)]">{breakdownText}</p>
            </section>
            <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
              <h2 className="text-sm font-semibold text-[var(--text-secondary)]">
                Projected Balance Through Payday
              </h2>
              <p className="tabular-nums mt-2 text-2xl font-bold">
                {isVisible ? formatMoney(projectedEndMinor, 'IDR') : DEFAULT_BALANCE_MASK}
              </p>
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                {firstDeficitDate
                  ? `Projected deficit date: ${firstDeficitDate}`
                  : 'No deficit projected through next payday.'}
              </p>
            </section>
            <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 sm:col-span-2">
              <h2 className="text-sm font-semibold text-[var(--text-secondary)]">
                Latte Factor & Fee Leaks (Active Month)
              </h2>
              <p className="tabular-nums mt-2 text-xl font-bold">
                {isVisible ? formatMoney(leaksMinor, 'IDR') : DEFAULT_BALANCE_MASK}
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
