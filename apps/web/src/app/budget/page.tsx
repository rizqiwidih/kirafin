'use client';

import {
  type AutoCategoryRuleEntity,
  aggregateExpenseSpend,
  type BudgetBucket,
  type BudgetEntity,
  type CategoryEntity,
  calculateAllocationBuckets,
  DEFAULT_BALANCE_MASK,
  evaluateCategoryBudget,
  formatMoney,
  getLocalDateParts,
  getPaydayCycleBounds,
  type TransactionEntity,
  type TxType,
  type WorkspaceEntity,
} from '@kirafin/core';
import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { createWebRepository } from '../../db/repository';

const LOCAL_USER_ID = 'local-owner';

export default function WebBudgetPage() {
  const [workspace, setWorkspace] = useState<WorkspaceEntity | null>(null);
  const [cycleOffsetMonths, setCycleOffsetMonths] = useState(0);
  const [categories, setCategories] = useState<CategoryEntity[]>([]);
  const [transactions, setTransactions] = useState<TransactionEntity[]>([]);
  const [splits, setSplits] = useState<
    Array<{
      transactionId: string;
      categoryId: string;
      amountMinor: number;
      deletedAt: string | null;
    }>
  >([]);
  const [budgets, setBudgets] = useState<BudgetEntity[]>([]);
  const [rules, setRules] = useState<AutoCategoryRuleEntity[]>([]);
  const [isVisible, setIsVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [limitText, setLimitText] = useState('1000000');
  const [rulePattern, setRulePattern] = useState('');
  const [ruleCategoryId, setRuleCategoryId] = useState('');

  const refDate = new Date();
  refDate.setUTCMonth(refDate.getUTCMonth() + cycleOffsetMonths);
  const cycleBounds = getPaydayCycleBounds({
    referenceIsoUtc: refDate.toISOString(),
    paydayDay: workspace?.paydayDay ?? 1,
    weekendShift: workspace?.paydayWeekendShift ?? 'none',
  });

  const loadBudgetData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const repo = createWebRepository();
      const ws = (await repo.listWorkspaces())[0] ?? null;
      setWorkspace(ws);
      if (!ws) return;
      const targetRef = new Date();
      targetRef.setUTCMonth(targetRef.getUTCMonth() + cycleOffsetMonths);
      const bounds = getPaydayCycleBounds({
        referenceIsoUtc: targetRef.toISOString(),
        paydayDay: ws.paydayDay,
        weekendShift: ws.paydayWeekendShift ?? 'none',
      });
      const [catRows, txRows, splitRows, budgetRows, ruleRows] = await Promise.all([
        repo.listCategories(ws.id),
        repo.listTransactions({ workspaceId: ws.id, role: 'owner', userId: LOCAL_USER_ID }),
        repo.listTransactionSplits(ws.id),
        repo.listBudgets(ws.id, bounds.cycleKey),
        repo.listAutoCategoryRules(ws.id),
      ]);
      setCategories(catRows);
      setTransactions(txRows);
      setSplits(splitRows);
      setBudgets(budgetRows);
      setRules(ruleRows);
      const firstExpenseCat = catRows.find((c) => c.txKind === 'expense')?.id ?? '';
      setSelectedCategoryId((prev) => prev || firstExpenseCat);
      setRuleCategoryId((prev) => prev || firstExpenseCat);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load budgets.');
    } finally {
      setLoading(false);
    }
  }, [cycleOffsetMonths]);

  useEffect(() => {
    void loadBudgetData();
  }, [loadBudgetData]);

  async function handleSaveLimit(e: FormEvent) {
    e.preventDefault();
    if (!workspace || !selectedCategoryId) return;
    const limitMinor = Number.parseInt(limitText.replace(/\D/g, ''), 10) || 0;
    const repo = createWebRepository();
    await repo.upsertBudgetWithOutbox({
      workspaceId: workspace.id,
      categoryId: selectedCategoryId,
      cycleKey: cycleBounds.cycleKey,
      limitMinor,
    });
    await loadBudgetData();
  }

  async function handleAddRule(e: FormEvent) {
    e.preventDefault();
    if (!workspace || !rulePattern.trim() || !ruleCategoryId) return;
    const repo = createWebRepository();
    await repo.upsertAutoCategoryRuleWithOutbox({
      workspaceId: workspace.id,
      pattern: rulePattern.trim(),
      matchType: 'contains',
      categoryId: ruleCategoryId,
    });
    setRulePattern('');
    await loadBudgetData();
  }

  const bucketMap = new Map(categories.map((c) => [c.id, c.budgetBucket as BudgetBucket]));
  const cycleTxs = transactions.filter(
    (t) =>
      getLocalDateParts(t.occurredAt).isoDate >= cycleBounds.startDate &&
      getLocalDateParts(t.occurredAt).isoDate <= cycleBounds.endDate,
  );
  const cycleTxIds = new Set(cycleTxs.map((t) => t.id));
  const spend = aggregateExpenseSpend({
    transactions: cycleTxs.map((t) => ({
      id: t.id,
      type: t.type as TxType,
      categoryId: t.categoryId,
      baseAmountMinor: t.baseAmountMinor,
      deletedAt: t.deletedAt,
    })),
    splits: splits.filter((split) => cycleTxIds.has(split.transactionId)),
    bucketByCategory: bucketMap,
  });
  const incomeInputs = cycleTxs
    .filter((t) => t.type === 'income')
    .map((t) => ({
      type: 'income' as TxType,
      baseAmountMinor: t.baseAmountMinor,
      bucket: 'none' as BudgetBucket,
      deletedAt: t.deletedAt,
    }));
  const allocation = calculateAllocationBuckets([...incomeInputs, ...spend.expenseInputs]);
  const spentByCat = spend.byCategory;
  const budgetByCat = new Map(budgets.map((b) => [b.categoryId, b]));
  const expenseCategories = categories.filter((c) => c.txKind === 'expense');
  const currency = workspace?.baseCurrency ?? 'IDR';

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-5 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-serif-accent text-lg text-[var(--accent-text)]">
            Plan the cycle, gently.
          </p>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            Budget, 50/30/20 &amp; Auto-Rules
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Cycle {cycleBounds.startDate} to {cycleBounds.endDate} ({cycleBounds.daysRemaining} days
            remaining)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCycleOffsetMonths((m) => m - 1)}
            className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
          >
            Prev Cycle
          </button>
          <button
            type="button"
            onClick={() => setCycleOffsetMonths((m) => m + 1)}
            className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
          >
            Next Cycle
          </button>
          <button
            type="button"
            onClick={() => setIsVisible((v) => !v)}
            aria-pressed={isVisible}
            className="min-h-[44px] rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
          >
            {isVisible ? 'Hide Values' : 'Show Values'}
          </button>
        </div>
      </div>

      {loading ? (
        <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6 text-sm text-[var(--text-secondary)]">
          Loading cycle budgets...
        </section>
      ) : null}

      {!loading && errorMessage ? (
        <section className="rounded-[24px] border border-[var(--danger)] bg-[var(--surface)] p-6">
          <p className="text-sm text-[var(--danger)]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void loadBudgetData()}
            className="mt-3 min-h-[44px] rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
          >
            Retry
          </button>
        </section>
      ) : null}

      {!loading && !errorMessage && !workspace ? (
        <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6">
          <p className="text-sm text-[var(--text-secondary)]">
            Initialize a workspace first to configure cycle budgets.
          </p>
          <Link
            href="/workspaces"
            className="mt-3 inline-flex min-h-[44px] items-center rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
          >
            Open Workspaces
          </Link>
        </section>
      ) : null}

      {!loading && !errorMessage && workspace ? (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            {allocation.buckets.map((bucket) => (
              <div
                key={bucket.bucket}
                className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5"
              >
                <p className="text-xs font-bold uppercase text-[var(--text-muted)]">
                  {bucket.bucket} (Target {bucket.targetPct}% · Actual {bucket.actualPct}%)
                </p>
                <p className="tabular-nums mt-2 text-2xl font-bold text-[var(--text-primary)]">
                  {isVisible ? formatMoney(bucket.actualMinor, currency) : DEFAULT_BALANCE_MASK}
                </p>
              </div>
            ))}
          </section>

          <form
            onSubmit={(e) => void handleSaveLimit(e)}
            className="grid gap-3 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 sm:grid-cols-3"
          >
            <select
              aria-label="Category to budget"
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
            >
              {expenseCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            <input
              value={limitText}
              onChange={(e) => setLimitText(e.target.value)}
              placeholder="Monthly cap (IDR)"
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
            >
              Save Category Limit
            </button>
          </form>

          <section className="grid gap-3 sm:grid-cols-2">
            {expenseCategories.map((cat) => {
              const b = budgetByCat.get(cat.id);
              const spent = spentByCat.get(cat.id) ?? 0;
              const status = evaluateCategoryBudget({
                categoryId: cat.id,
                limitMinor: b?.limitMinor ?? 0,
                spentMinor: spent,
                alertThresholdPct: b?.alertThresholdPct ?? 80,
              });
              const pct = Math.min(100, status.usedPct);
              return (
                <div
                  key={cat.id}
                  className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">{cat.name}</span>
                    <span
                      className={`text-xs font-bold uppercase ${
                        status.status === 'exceeded'
                          ? 'text-[var(--expense)]'
                          : status.status === 'warning'
                            ? 'text-[var(--warning)]'
                            : 'text-[var(--income)]'
                      }`}
                    >
                      {status.status}
                    </span>
                  </div>
                  <p className="tabular-nums mt-1 text-xs text-[var(--text-secondary)]">
                    {isVisible
                      ? `${formatMoney(spent, currency)} / ${formatMoney(b?.limitMinor ?? 0, currency)}`
                      : `${DEFAULT_BALANCE_MASK} / ${DEFAULT_BALANCE_MASK}`}
                  </p>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-elevated)]">
                    <div className="h-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </section>

          <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Auto-Categorization Rules ({rules.length})
            </h2>
            <form
              onSubmit={(e) => void handleAddRule(e)}
              className="mt-3 grid gap-3 sm:grid-cols-3"
            >
              <input
                value={rulePattern}
                onChange={(e) => setRulePattern(e.target.value)}
                placeholder="Merchant keyword (e.g. GRAB)"
                className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
              />
              <select
                aria-label="Rule target category"
                value={ruleCategoryId}
                onChange={(e) => setRuleCategoryId(e.target.value)}
                className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="min-h-[44px] rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
              >
                Add Auto-Rule
              </button>
            </form>
          </section>
        </>
      ) : null}
    </div>
  );
}
