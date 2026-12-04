'use client';

import { buildStatement, formatMoney } from '@kirafin/core';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { createWebRepository } from '../../../db/repository';

const LOCAL_USER_ID = 'local-owner';

export default function CardStatementPage() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [wallets, setWallets] = useState<
    Array<{
      id: string;
      name: string;
      type: string;
      currencyCode: string;
      statementDay: number | null;
      dueDay: number | null;
    }>
  >([]);
  const [transactions, setTransactions] = useState<
    Array<{
      id: string;
      walletId: string;
      counterpartyWalletId: string | null;
      amountMinor: number;
      occurredAt: string;
      type: string;
      installmentGroupId: string | null;
    }>
  >([]);
  const [cardId, setCardId] = useState('');
  const [bankId, setBankId] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  const cycleKey = new Date().toISOString().slice(0, 7);

  useEffect(() => {
    void (async () => {
      const repo = createWebRepository();
      const list = await repo.listWorkspaces();
      const targetId = list[0]?.id ?? null;
      setWorkspaceId(targetId);
      if (!targetId) return;
      const [wsWallets, wsTx] = await Promise.all([
        repo.listWallets({ workspaceId: targetId, role: 'owner', userId: LOCAL_USER_ID }),
        repo.listTransactions({ workspaceId: targetId, role: 'owner', userId: LOCAL_USER_ID }),
      ]);
      setWallets(wsWallets);
      setTransactions(wsTx);
      setCardId(wsWallets.find((wallet) => wallet.type === 'credit_card')?.id ?? '');
      setBankId(wsWallets.find((wallet) => wallet.type === 'bank')?.id ?? '');
    })();
  }, []);

  const card = wallets.find((wallet) => wallet.id === cardId);
  const cards = wallets.filter((wallet) => wallet.type === 'credit_card');
  const banks = wallets.filter((wallet) => wallet.type === 'bank');

  const statement = useMemo(() => {
    if (!card) return null;
    return buildStatement({
      walletId: card.id,
      cycleKey,
      closingDay: card.statementDay ?? 25,
      dueDay: card.dueDay ?? 10,
      currencyCode: card.currencyCode,
      transactions: transactions
        .filter((tx) => tx.walletId === card.id || tx.counterpartyWalletId === card.id)
        .map((tx) => ({
          id: tx.id,
          amountMinor: tx.amountMinor,
          occurredAt: tx.occurredAt,
          type: tx.type as 'expense' | 'income' | 'transfer',
          installmentGroupId: tx.installmentGroupId,
          walletId: tx.walletId,
          counterpartyWalletId: tx.counterpartyWalletId,
        })),
    });
  }, [card, cycleKey, transactions]);

  async function handleSave() {
    if (!workspaceId || !statement) return;
    const repo = createWebRepository();
    await repo.saveCardStatementWithOutbox({
      workspaceId,
      walletId: statement.walletId,
      cycleKey: statement.cycleKey,
      statementMinor: statement.statementMinor,
      minimumDueMinor: statement.minimumDueMinor,
      closeDate: statement.closeDate,
      dueDate: statement.dueDate,
    });
    setStatus('Statement saved.');
  }

  async function handlePay() {
    if (!workspaceId || !statement || !bankId) return;
    const repo = createWebRepository();
    const saved = (await repo.listCardStatements(workspaceId)).find(
      (row) => row.walletId === statement.walletId && row.cycleKey === statement.cycleKey,
    );
    if (!saved) {
      setStatus('Save the statement first.');
      return;
    }
    if (saved.paidAt) {
      setStatus('Statement already paid.');
      return;
    }
    await repo.payCardStatementWithOutbox({
      workspaceId,
      statementId: saved.id,
      sourceWalletId: bankId,
      amountMinor: saved.statementMinor,
      createdBy: LOCAL_USER_ID,
    });
    setStatus('Payment recorded.');
  }

  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-5 py-8 text-[var(--text-primary)]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-serif-accent text-lg text-[var(--accent-text)]">Know what is due.</p>
          <h1 className="text-xl font-bold tracking-tight">Credit card statement</h1>
        </div>
        <Link
          href="/wallets"
          className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] px-3 text-sm font-semibold"
        >
          Wallets
        </Link>
      </div>

      {!statement ? (
        <p className="text-sm text-[var(--text-secondary)]">No credit card wallet yet.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {cards.map((wallet) => (
              <button
                key={wallet.id}
                type="button"
                onClick={() => setCardId(wallet.id)}
                className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${
                  wallet.id === cardId
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border-[var(--border-control)] bg-[var(--bg)]'
                }`}
              >
                {wallet.name}
              </button>
            ))}
          </div>

          <section className="flex flex-col gap-2 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
            <span className="text-xs text-[var(--text-secondary)]">{cycleKey}</span>
            <span className="text-3xl font-bold">
              {formatMoney(statement.statementMinor, card?.currencyCode ?? 'IDR')}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              Minimum due: {formatMoney(statement.minimumDueMinor, card?.currencyCode ?? 'IDR')}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">
              {statement.closeDate} → {statement.dueDate}
            </span>
          </section>

          <div className="flex flex-wrap gap-2">
            {banks.map((wallet) => (
              <button
                key={wallet.id}
                type="button"
                onClick={() => setBankId(wallet.id)}
                className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${
                  wallet.id === bankId
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border-[var(--border-control)] bg-[var(--bg)]'
                }`}
              >
                {wallet.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleSave()}
              className="min-h-[44px] rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
            >
              Save statement
            </button>
            <button
              type="button"
              onClick={() => void handlePay()}
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-4 text-sm font-semibold"
            >
              Pay in full
            </button>
          </div>

          {status ? <p className="text-xs text-[var(--text-secondary)]">{status}</p> : null}
        </>
      )}
    </main>
  );
}
