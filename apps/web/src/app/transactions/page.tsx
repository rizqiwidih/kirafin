'use client';

import {
  type CategoryEntity,
  DEFAULT_BALANCE_MASK,
  findDuplicateSuggestions,
  formatMoney,
  type TransactionEntity,
  type TxType,
  type WalletEntity,
} from '@kirafin/core';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { createWebRepository } from '../../db/repository';

const LOCAL_USER_ID = 'local-owner';
type FilterKind = 'all' | 'expense' | 'income' | 'transfer' | 'adjustment';

export default function WebTransactionsPage() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<TransactionEntity[]>([]);
  const [wallets, setWallets] = useState<WalletEntity[]>([]);
  const [categories, setCategories] = useState<CategoryEntity[]>([]);
  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [walletFilter, setWalletFilter] = useState<string>('all');
  const [isBalanceVisible, setIsBalanceVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const repo = createWebRepository();
      const ws = (await repo.listWorkspaces())[0];
      if (!ws) {
        setWorkspaceId(null);
        setTransactions([]);
        return;
      }
      setWorkspaceId(ws.id);
      const [txRows, walletRows, catRows, dismissalRows] = await Promise.all([
        repo.listTransactions({ workspaceId: ws.id, role: 'owner', userId: LOCAL_USER_ID }),
        repo.listWallets({ workspaceId: ws.id, role: 'owner', userId: LOCAL_USER_ID }),
        repo.listCategories(ws.id),
        repo.listDuplicateDismissals(ws.id),
      ]);
      setTransactions(txRows);
      setWallets(walletRows);
      setCategories(catRows);
      setDismissed(dismissalRows.map((row) => row.signature));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to read transactions ledger.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger]);

  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const filtered = transactions.filter((tx) => {
    if (filterKind !== 'all' && tx.type !== filterKind) return false;
    if (walletFilter !== 'all' && tx.walletId !== walletFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const cat = tx.categoryId ? (categoryMap.get(tx.categoryId) ?? '') : '';
      const haystack = `${tx.merchantName ?? ''} ${tx.note ?? ''} ${cat}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  async function handleDuplicate(tx: TransactionEntity) {
    if (!workspaceId) return;
    const repo = createWebRepository();
    await repo.recordTransactionWithOutbox({
      workspaceId,
      walletId: tx.walletId,
      counterpartyWalletId: tx.counterpartyWalletId,
      categoryId: tx.categoryId,
      type: tx.type as TxType,
      amountMinor: tx.amountMinor,
      feeMinor: tx.feeMinor,
      merchantName: tx.merchantName,
      note: tx.note,
      createdBy: LOCAL_USER_ID,
    });
    await loadLedger();
  }

  async function handleDelete(txId: string) {
    if (!workspaceId) return;
    const repo = createWebRepository();
    await repo.softDeleteTransactionWithOutbox({ workspaceId, transactionId: txId });
    await loadLedger();
  }

  async function handleDismissDuplicate(signature: string, transactionId: string) {
    if (!workspaceId) return;
    const repo = createWebRepository();
    await repo.dismissDuplicateWithOutbox({
      workspaceId,
      signature,
      transactionId,
      dismissedBy: LOCAL_USER_ID,
    });
    setDismissed((prev) => [...prev, signature]);
  }

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Transactions Ledger</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Search, filter, duplicate, or remove entries stored in IndexedDB with outbox sync.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setIsBalanceVisible((p) => !p)}
            aria-pressed={isBalanceVisible}
            className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-4 text-sm font-semibold text-[var(--text-primary)]"
          >
            {isBalanceVisible ? 'Hide Amounts' : 'Show Amounts'}
          </button>
          <Link
            href="/quick-add"
            className="inline-flex min-h-[44px] items-center rounded-[8px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
          >
            + Add Transaction
          </Link>
        </div>
      </div>

      <section className="grid gap-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--text-secondary)]">
          Search Merchant, Category, or Note
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. Kopi Kenangan"
            className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--text-secondary)]">
          Type Filter
          <select
            value={filterKind}
            onChange={(e) => setFilterKind(e.target.value as FilterKind)}
            className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All Types</option>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="transfer">Transfer</option>
            <option value="adjustment">Adjustment</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--text-secondary)]">
          Wallet Filter
          <select
            value={walletFilter}
            onChange={(e) => setWalletFilter(e.target.value)}
            className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="all">All Wallets</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      {!loading && workspaceId
        ? findDuplicateSuggestions(transactions, new Set(dismissed))
            .slice(0, 3)
            .map((pair) => (
              <section
                key={`${pair.signature}:${pair.second.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--warning)] bg-[var(--surface)] p-4"
              >
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-bold">Possible duplicate</span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    {pair.first.merchantName ?? pair.first.occurredAt.slice(0, 10)} ·{' '}
                    {formatMoney(pair.first.amountMinor, 'IDR')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDismissDuplicate(pair.signature, pair.second.id)}
                  className="min-h-[44px] rounded-[9px] border border-[var(--border-control)] px-3 text-xs font-semibold"
                >
                  Dismiss
                </button>
              </section>
            ))
        : null}

      {loading ? (
        <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6 text-sm text-[var(--text-secondary)]">
          Loading local transactions...
        </section>
      ) : null}

      {!loading && errorMessage ? (
        <section className="rounded-[14px] border border-[var(--danger)] bg-[var(--surface)] p-6">
          <p className="text-sm text-[var(--danger)]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void loadLedger()}
            className="mt-3 min-h-[44px] rounded-[8px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
          >
            Retry
          </button>
        </section>
      ) : null}

      {!loading && !errorMessage && filtered.length === 0 ? (
        <section className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {transactions.length === 0
              ? 'No transactions recorded yet.'
              : 'No transactions match these filters.'}
          </p>
          <div className="mt-3 flex gap-2">
            {transactions.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilterKind('all');
                  setWalletFilter('all');
                }}
                className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] px-4 text-sm font-semibold text-[var(--text-primary)]"
              >
                Reset Filters
              </button>
            ) : (
              <Link
                href="/quick-add"
                className="inline-flex min-h-[44px] items-center rounded-[8px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
              >
                Add Transaction
              </Link>
            )}
          </div>
        </section>
      ) : null}

      {!loading && !errorMessage && filtered.length > 0 ? (
        <section className="overflow-x-auto rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)]">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-xs font-bold uppercase text-[var(--text-muted)]">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Merchant / Note</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Wallet</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((tx) => {
                const isIncome =
                  tx.type === 'income' ||
                  (tx.type === 'adjustment' && tx.adjustmentDirection !== 'out');
                const isTransfer = tx.type === 'transfer';
                const sign = isTransfer ? '' : isIncome ? '+' : '-';
                const amountColor = isTransfer
                  ? 'text-[var(--text-primary)]'
                  : isIncome
                    ? 'text-[var(--income)]'
                    : 'text-[var(--expense)]';
                return (
                  <tr
                    key={tx.id}
                    className="border-b border-[var(--border-subtle)] last:border-b-0"
                  >
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                      {tx.occurredAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                      {tx.merchantName || tx.note || tx.type}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {tx.categoryId ? (categoryMap.get(tx.categoryId) ?? 'Category') : tx.type}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {walletMap.get(tx.walletId) ?? 'Wallet'}
                    </td>
                    <td className={`tabular-nums px-4 py-3 text-right font-bold ${amountColor}`}>
                      {isBalanceVisible
                        ? `${sign}${formatMoney(tx.amountMinor, tx.currencyCode)}`
                        : DEFAULT_BALANCE_MASK}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDuplicate(tx)}
                          className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                        >
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(tx.id)}
                          className="min-h-[44px] rounded-[8px] border border-[var(--danger)] px-3 text-xs font-semibold text-[var(--danger)]"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
}
