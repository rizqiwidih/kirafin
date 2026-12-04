'use client';

import {
  computeRecordedTotalBalanceMinor,
  DEFAULT_BALANCE_MASK,
  formatMoney,
  type WalletEntity,
  type WorkspaceEntity,
} from '@kirafin/core';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { createWebRepository } from '../db/repository';
import type { MarketRateRecord } from '../db/schema';
import { signOutAndWipeWebData } from '../lib/authSession';
import { syncActiveWorkspaceWeb } from '../lib/syncEngine';

const LOCAL_USER_ID = 'local-owner';

export default function HomePage() {
  const [isBalanceVisible, setIsBalanceVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceEntity | null>(null);
  const [wallets, setWallets] = useState<WalletEntity[]>([]);
  const [fxRates, setFxRates] = useState<MarketRateRecord[]>([]);
  const [pendingOutboxCount, setPendingOutboxCount] = useState(0);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const repo = createWebRepository();
      const [workspaceList, cachedRates] = await Promise.all([
        repo.listWorkspaces(),
        repo.listMarketRates(),
      ]);
      setFxRates(cachedRates.filter((r) => r.symbol.startsWith('FX:')).slice(0, 6));
      const current = workspaceList[0] ?? null;
      setActiveWorkspace(current);
      if (current) {
        const [wsWallets, outboxCount] = await Promise.all([
          repo.listWallets({ workspaceId: current.id, role: 'owner', userId: LOCAL_USER_ID }),
          repo.countPendingOutbox(current.id),
        ]);
        setWallets(wsWallets);
        setPendingOutboxCount(outboxCount);
      } else {
        setWallets([]);
        setPendingOutboxCount(0);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to read local IndexedDB ledger.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleSyncNow() {
    if (!activeWorkspace) return;
    setSyncMessage(null);
    const result = await syncActiveWorkspaceWeb(activeWorkspace.id);
    if (result.status === 'offline') {
      setSyncMessage('Offline mode: configure Supabase credentials to enable cloud sync.');
    } else if (result.conflictCount > 0) {
      setSyncMessage(`Sync finished with ${result.conflictCount} role or permission conflict.`);
    } else {
      setSyncMessage('Cloud sync finished cleanly.');
    }
    await loadDashboard();
  }

  async function handleSignOut() {
    await signOutAndWipeWebData();
    setSyncMessage('Signed out and cleared local browser ledger.');
    await loadDashboard();
  }

  const currency = activeWorkspace?.baseCurrency ?? 'IDR';
  const totalMinor = computeRecordedTotalBalanceMinor(wallets, currency);

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-5 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-serif-accent text-lg text-[var(--accent-text)]">
            Your household, in balance.
          </p>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            {activeWorkspace ? `${activeWorkspace.name} Overview` : 'Kirafin Workspace Overview'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Offline-first household balances synced through PostgreSQL and Dexie.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/workspaces"
            className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold hover:opacity-90"
          >
            {activeWorkspace ? activeWorkspace.name : 'Workspaces'}
          </Link>
          <button
            type="button"
            onClick={() => void handleSyncNow()}
            className="min-h-[44px] min-w-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)] hover:opacity-90"
          >
            Sync {pendingOutboxCount > 0 ? `(${pendingOutboxCount})` : ''}
          </button>
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)] hover:opacity-90"
          >
            Sign In
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold text-[var(--text-secondary)] hover:opacity-90"
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        {fxRates.length > 0 ? (
          <div className="flex flex-wrap gap-4 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)]">
            {fxRates.map((item) => (
              <span key={item.symbol} className="tabular-nums">
                {item.symbol.replace('FX:', '').replace('_', '/')}{' '}
                {formatMoney(Math.round(item.rate), 'IDR')}
              </span>
            ))}
          </div>
        ) : null}

        {syncMessage ? (
          <div className="rounded-[24px] border border-[var(--border-control)] bg-[var(--surface)] p-3 text-sm text-[var(--text-secondary)]">
            {syncMessage}
          </div>
        ) : null}

        {loading ? (
          <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6 text-sm text-[var(--text-secondary)]">
            Loading local IndexedDB workspaces and balances...
          </section>
        ) : null}

        {!loading && errorMessage ? (
          <section className="rounded-[24px] border border-[var(--danger)] bg-[var(--surface)] p-6">
            <p className="text-sm text-[var(--danger)]">{errorMessage}</p>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="mt-3 min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
            >
              Retry
            </button>
          </section>
        ) : null}

        {!loading && !errorMessage ? (
          <section
            aria-labelledby="balance-heading"
            className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1
                  id="balance-heading"
                  className="text-sm font-medium text-[var(--text-secondary)]"
                >
                  Total Liquid Balance
                </h1>
                <p className="tabular-nums mt-2 text-3xl font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-4xl">
                  {isBalanceVisible ? formatMoney(totalMinor, currency) : DEFAULT_BALANCE_MASK}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBalanceVisible((prev) => !prev)}
                aria-pressed={isBalanceVisible}
                className="min-h-[44px] min-w-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] hover:opacity-90 active:opacity-80"
              >
                {isBalanceVisible ? 'Hide Balance' : 'Show Balance'}
              </button>
            </div>

            {wallets.length === 0 ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--bg)] p-4">
                <p className="text-sm text-[var(--text-secondary)]">
                  No local workspace initialized in this browser yet.
                </p>
                <Link
                  href="/workspaces"
                  className="inline-flex min-h-[44px] items-center rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
                >
                  Set Up Workspace
                </Link>
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {wallets.map((wallet) => (
                  <div
                    key={wallet.id}
                    className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--bg)] p-4"
                  >
                    <p className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                      {wallet.type}
                    </p>
                    <p className="mt-1 text-base font-semibold">{wallet.name}</p>
                    <p className="tabular-nums mt-2 text-lg font-bold">
                      {formatMoney(wallet.cachedBalanceMinor, wallet.currencyCode)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
