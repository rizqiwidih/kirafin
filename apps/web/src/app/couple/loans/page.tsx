'use client';

import { formatMoney, parseMoneyInputOrZero } from '@kirafin/core';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { createWebRepository } from '../../../db/repository';
import type { CoupleLoanRecord, WorkspaceMemberRecord } from '../../../db/schema';

const LOCAL_USER_ID = 'local-owner';

export default function CoupleLoansPage() {
  const [loading, setLoading] = useState(true);
  const [loans, setLoans] = useState<CoupleLoanRecord[]>([]);
  const [members, setMembers] = useState<WorkspaceMemberRecord[]>([]);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [borrowerId, setBorrowerId] = useState('');
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [paymentText, setPaymentText] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (targetId: string) => {
    const repo = createWebRepository();
    setLoans(await repo.listCoupleLoans(targetId));
    setMembers((await repo.listWorkspaceMembers(targetId)).filter((member) => !member.deletedAt));
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const repo = createWebRepository();
        const list = await repo.listWorkspaces();
        const targetId = list[0]?.id ?? null;
        setWorkspaceId(targetId);
        if (targetId) {
          await refresh(targetId);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load couple loans.');
      } finally {
        setLoading(false);
      }
    })();
  }, [refresh]);

  async function handleCreate() {
    if (!workspaceId || !borrowerId || parseMoneyInputOrZero(amountText) <= 0) return;
    const repo = createWebRepository();
    const principal = parseMoneyInputOrZero(amountText);
    await repo.upsertCoupleLoanWithOutbox({
      workspaceId,
      lenderUserId: LOCAL_USER_ID,
      borrowerUserId: borrowerId,
      principalMinor: principal,
      remainingMinor: principal,
      note: note.trim() || null,
    });
    setAmountText('');
    setNote('');
    await refresh(workspaceId);
  }

  async function handlePay(loan: CoupleLoanRecord) {
    if (!workspaceId) return;
    const amount = parseMoneyInputOrZero(paymentText[loan.id] ?? '');
    if (amount <= 0) return;
    const repo = createWebRepository();
    await repo.recordCoupleLoanPaymentWithOutbox({
      workspaceId,
      loanId: loan.id,
      amountMinor: Math.min(amount, loan.remainingMinor),
    });
    setPaymentText((prev) => ({ ...prev, [loan.id]: '' }));
    await refresh(workspaceId);
  }

  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-5 py-8 text-[var(--text-primary)]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-serif-accent text-lg text-[var(--accent-text)]">
            Lend clearly, repay calmly.
          </p>
          <h1 className="text-xl font-bold tracking-tight">Couple loans</h1>
        </div>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] px-3 text-sm font-semibold"
        >
          Dashboard
        </Link>
      </div>
      <p className="text-sm text-[var(--text-secondary)]">
        Tracking only. A loan never changes a wallet balance or net worth.
      </p>

      {error ? (
        <div
          role="alert"
          className="rounded-[24px] border border-[var(--danger)] p-4 text-sm text-[var(--danger)]"
        >
          {error}
        </div>
      ) : null}

      <section className="flex flex-col gap-3 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
        <h2 className="text-base font-bold">Lend to a member</h2>
        <div className="flex flex-wrap gap-2">
          {members
            .filter((member) => member.userId !== LOCAL_USER_ID)
            .map((member) => (
              <button
                key={member.id}
                type="button"
                onClick={() => setBorrowerId(member.userId)}
                className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${
                  borrowerId === member.userId
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                    : 'border-[var(--border-control)] bg-[var(--bg)]'
                }`}
              >
                {member.userId.slice(-6)}
              </button>
            ))}
        </div>
        <input
          type="text"
          inputMode="numeric"
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          placeholder="100000"
          className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
        />
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note"
          className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
        />
        <button
          type="button"
          onClick={() => void handleCreate()}
          className="min-h-[44px] self-start rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
        >
          Save loan
        </button>
      </section>

      {loading ? (
        <p className="text-sm text-[var(--text-secondary)]">Loading loans...</p>
      ) : loans.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">No loans yet.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {loans.map((loan) => (
            <div
              key={loan.id}
              className="flex flex-col gap-2 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold">
                  {formatMoney(loan.remainingMinor, 'IDR')} /{' '}
                  {formatMoney(loan.principalMinor, 'IDR')}
                </span>
                <span className="text-xs uppercase text-[var(--text-muted)]">{loan.status}</span>
              </div>
              <span className="font-mono text-xs break-all text-[var(--text-secondary)]">
                {loan.borrowerUserId}
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={paymentText[loan.id] ?? ''}
                  onChange={(e) =>
                    setPaymentText((prev) => ({ ...prev, [loan.id]: e.target.value }))
                  }
                  placeholder="Payment amount"
                  className="min-h-[44px] min-w-0 flex-1 rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() => void handlePay(loan)}
                  className="min-h-[44px] rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
                >
                  Pay
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
