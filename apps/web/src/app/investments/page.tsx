'use client';

import {
  type AssetClass,
  DEFAULT_BALANCE_MASK,
  evaluateInvestmentPortfolio,
  formatMoney,
} from '@kirafin/core';
import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { createWebRepository } from '../../db/repository';
import type { InvestmentHoldingRecord } from '../../db/schema';

export default function WebInvestmentsPage() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [walletId, setWalletId] = useState<string | null>(null);
  const [holdings, setHoldings] = useState<InvestmentHoldingRecord[]>([]);
  const [isVisible, setIsVisible] = useState(false);

  const [assetClass, setAssetClass] = useState<AssetClass>('gold');
  const [symbol, setSymbol] = useState('GOLD:XAU_IDR_GRAM');
  const [displayName, setDisplayName] = useState('Antam Gold');
  const [qtyText, setQtyText] = useState('5');
  const [avgBuyText, setAvgBuyText] = useState('1350000');

  const loadHoldings = useCallback(async () => {
    const repo = createWebRepository();
    const ws = (await repo.listWorkspaces())[0];
    if (!ws) return;
    setWorkspaceId(ws.id);
    const wallets = await repo.listWallets({
      workspaceId: ws.id,
      role: 'owner',
      userId: 'local-owner',
    });
    setWalletId(wallets[0]?.id ?? null);
    setHoldings(await repo.listHoldings(ws.id));
  }, []);

  useEffect(() => {
    void loadHoldings();
  }, [loadHoldings]);

  async function handleAddHolding(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !walletId) return;
    const repo = createWebRepository();
    await repo.upsertHoldingWithOutbox({
      workspaceId,
      walletId,
      assetClass,
      symbol,
      displayName,
      quantity: Number.parseFloat(qtyText) || 1,
      avgBuyPriceMinor: Number.parseInt(avgBuyText.replace(/[^0-9]/g, ''), 10) || 1,
    });
    await loadHoldings();
  }

  const summary = evaluateInvestmentPortfolio(holdings, {});

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div>
            <p className="font-serif-accent text-lg text-[var(--accent-text)]">
              Steady growth, in view.
            </p>
            <h1 className="text-lg font-bold">Investments & Multi-Currency</h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIsVisible((v) => !v)}
              className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
            >
              {isVisible ? 'Hide Values' : 'Show Values'}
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
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-5 py-6">
        <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-semibold text-[var(--text-secondary)]">
            Portfolio Market Value
          </h2>
          <p className="tabular-nums mt-2 text-2xl font-bold">
            {isVisible ? formatMoney(summary.totalMarketValueMinor, 'IDR') : DEFAULT_BALANCE_MASK}
          </p>
        </section>

        <form
          onSubmit={(e) => void handleAddHolding(e)}
          className="grid gap-3 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5 sm:grid-cols-2"
        >
          <select
            aria-label="Asset class"
            value={assetClass}
            onChange={(e) => setAssetClass(e.target.value as AssetClass)}
            className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
          >
            <option value="gold">Gold</option>
            <option value="silver">Silver</option>
            <option value="stock">Stocks</option>
            <option value="etf">ETFs</option>
            <option value="mutual_fund">Mutual Funds</option>
            <option value="bond">Bonds</option>
            <option value="crypto">Crypto</option>
            <option value="forex">Forex</option>
          </select>
          <input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="Symbol"
            className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
          />
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Display Name"
            className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
          />
          <input
            value={qtyText}
            onChange={(e) => setQtyText(e.target.value)}
            placeholder="Quantity"
            className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
          />
          <input
            value={avgBuyText}
            onChange={(e) => setAvgBuyText(e.target.value)}
            placeholder="Avg Buy Price (IDR)"
            className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
          />
          <button
            type="submit"
            className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
          >
            Add Holding
          </button>
        </form>
      </main>
    </div>
  );
}
