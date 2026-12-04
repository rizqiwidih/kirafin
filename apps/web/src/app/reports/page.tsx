'use client';

import {
  buildCashflowForecast,
  calculateFinancialHealthScore,
  DEFAULT_BALANCE_MASK,
  detectLatteFactorAndAnomalies,
  formatMoney,
  getLocalDateParts,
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
      const today = getLocalDateParts(new Date().toISOString()).isoDate;
      const cycle = getPaydayCycleBounds({
        referenceIsoUtc: new Date().toISOString(),
        paydayDay: ws.paydayDay,
        weekendShift: ws.paydayWeekendShift ?? 'none',
      });
      const [wallets, txs, bills, budgets, categories, goals, debtPayments, splits] =
        await Promise.all([
          repo.listWallets({ workspaceId: ws.id, role: 'owner', userId: 'local-owner' }),
          repo.listTransactions({ workspaceId: ws.id, role: 'owner', userId: 'local-owner' }),
          repo.listBills(ws.id),
          db.budgets.where('workspaceId').equals(ws.id).toArray(),
          db.categories.where('workspaceId').equals(ws.id).toArray(),
          db.goals.where('workspaceId').equals(ws.id).toArray(),
          db.debtPayments.where('workspaceId').equals(ws.id).toArray(),
          db.transactionSplits.where('workspaceId').equals(ws.id).toArray(),
        ]);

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
        .filter(
          (t) =>
            t.type === 'income' && getLocalDateParts(t.occurredAt).isoDate.slice(0, 7) === monthKey,
        )
        .reduce((s, t) => s + t.baseAmountMinor, 0);
      const monthExpense = txs
        .filter(
          (t) =>
            t.type === 'expense' &&
            getLocalDateParts(t.occurredAt).isoDate.slice(0, 7) === monthKey,
        )
        .reduce((s, t) => s + t.baseAmountMinor, 0);

      // Per-category spend for the month, including split children.
      const txById = new Map(txs.map((tx) => [tx.id, tx]));
      const spendByCategory = new Map<string, number>();
      const addSpend = (categoryId: string | null, amountMinor: number) => {
        if (!categoryId) return;
        spendByCategory.set(categoryId, (spendByCategory.get(categoryId) ?? 0) + amountMinor);
      };
      for (const tx of txs) {
        if (tx.type !== 'expense' || tx.deletedAt || tx.isSplitParent) continue;
        if (getLocalDateParts(tx.occurredAt).isoDate.slice(0, 7) !== monthKey) continue;
        addSpend(tx.categoryId, tx.baseAmountMinor);
      }
      for (const split of splits) {
        if (split.deletedAt) continue;
        const parent = txById.get(split.transactionId);
        if (!parent || getLocalDateParts(parent.occurredAt).isoDate.slice(0, 7) !== monthKey)
          continue;
        addSpend(split.categoryId, split.amountMinor);
      }

      const budgetsWithSpend = budgets.flatMap((budget) => {
        if (budget.deletedAt || budget.cycleKey !== monthKey || !budget.categoryId) return [];
        return [
          {
            limitMinor: budget.limitMinor,
            spentMinor: spendByCategory.get(budget.categoryId) ?? 0,
          },
        ];
      });

      const needsCategoryIds = new Set(
        categories.filter((c) => c.budgetBucket === 'needs').map((c) => c.id),
      );
      let monthlyNeedsMinor = 0;
      for (const [categoryId, amountMinor] of spendByCategory) {
        if (needsCategoryIds.has(categoryId)) monthlyNeedsMinor += amountMinor;
      }

      const emergencySavedMinor = goals
        .filter((goal) => !goal.deletedAt && goal.isEmergencyFund)
        .reduce((sum, goal) => sum + goal.savedMinor, 0);
      const monthlyDebtPaymentMinor = debtPayments
        .filter((payment) => !payment.deletedAt && payment.paidAt.slice(0, 7) === monthKey)
        .reduce((sum, payment) => sum + payment.amountMinor, 0);

      const score = calculateFinancialHealthScore({
        monthlyIncomeMinor: monthIncome,
        monthlyExpenseMinor: monthExpense,
        budgetsWithSpend,
        emergencySavedMinor,
        monthlyNeedsMinor,
        monthlyDebtPaymentMinor,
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
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div>
            <p className="font-serif-accent text-lg text-[var(--accent-text)]">
              The shape of your month.
            </p>
            <h1 className="text-lg font-bold">Reports, Forecast & Health Score</h1>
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
        {loading ? (
          <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 text-sm">
            Calculating analytics...
          </section>
        ) : (
          <>
            <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
              <h2 className="text-sm font-semibold text-[var(--text-secondary)]">
                Financial Health Score
              </h2>
              <p className="mt-2 text-3xl font-bold">{healthScore} / 100</p>
              <p className="mt-2 text-xs text-[var(--text-muted)]">{breakdownText}</p>
            </section>
            <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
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
            <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 sm:col-span-2">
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
