'use client';

import {
  type AiDraftTransaction,
  extractChatDraftBlock,
  formatDynamicCopy,
  formatMoney,
  type Locale,
  type TonePersona,
} from '@kirafin/core';
import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { createWebRepository } from '../../db/repository';
import {
  fetchWebAiConfigPublic,
  invokeWebKiraProxy,
  type PublicWorkspaceAiConfig,
} from '../../lib/aiClient';

interface ChatTurn {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly content: string;
  readonly draft?: AiDraftTransaction | null;
}

export default function WebKiraChatPage() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [config, setConfig] = useState<PublicWorkspaceAiConfig | null>(null);
  const [locale] = useState<Locale>('id');
  const [tone] = useState<TonePersona>('casual_friendly');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [inputText, setInputText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    const repo = createWebRepository();
    const list = await repo.listWorkspaces();
    const wsId = list[0]?.id ?? null;
    setWorkspaceId(wsId);
    if (!wsId) return;
    const cfg = await fetchWebAiConfigPublic(wsId).catch(() => null);
    setConfig(cfg);
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    if (!workspaceId || !inputText.trim()) return;
    setErrorMessage(null);
    const content = inputText.trim();
    setInputText('');

    const nextTurns: ChatTurn[] = [...turns, { id: `u_${Date.now()}`, role: 'user', content }];
    setTurns(nextTurns);

    try {
      const repo = createWebRepository();
      const wallets = await repo.listWallets({
        workspaceId,
        role: 'owner',
        userId: 'local-owner',
      });
      const res = await invokeWebKiraProxy({
        workspaceId,
        task: 'chat',
        locale,
        tone,
        privacyMode: config?.privacy_mode ?? true,
        messages: nextTurns.map((t) => ({ role: t.role, content: t.content })),
        contextSnapshot: {
          currency: 'IDR',
          wallets: wallets.map((w) => ({
            id: w.id,
            name: w.name,
            type: w.type,
            balance_minor: w.cachedBalanceMinor,
          })),
        },
      });
      const reply = res.reply ?? '';
      setTurns((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: reply,
          draft: extractChatDraftBlock(reply),
        },
      ]);
    } catch {
      setErrorMessage(formatDynamicCopy('error_ai_offline', { locale, tone }));
    }
  }

  async function handleConfirmDraft(draft: AiDraftTransaction) {
    if (!workspaceId) return;
    const repo = createWebRepository();
    const wallets = await repo.listWallets({
      workspaceId,
      role: 'owner',
      userId: 'local-owner',
    });
    const wallet = wallets[0];
    if (!wallet) return;

    await repo.recordTransactionWithOutbox({
      workspaceId,
      walletId: wallet.id,
      type: draft.type,
      amountMinor: draft.amount_minor,
      feeMinor: draft.fee_minor,
      merchantName: draft.merchant_name ?? 'Kira Draft',
      note: draft.note ?? 'Confirmed from Kira Web Chat',
      source: 'voice_ai',
      createdBy: 'local-owner',
    });
    setStatusMessage(`Saved ${formatMoney(draft.amount_minor, draft.currency_code)}.`);
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div>
            <p className="font-serif-accent text-lg text-[var(--accent-text)]">Ask, and know.</p>
            <h1 className="text-lg font-bold">Ask Kira</h1>
          </div>
          <div className="flex gap-2">
            <Link
              href="/settings/ai"
              className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
            >
              AI Settings
            </Link>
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
        {!config?.is_enabled ? (
          <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6">
            <h2 className="text-base font-bold">Kira AI is not configured</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Connect an OpenAI-compatible Base URL, encrypted API key, and primary model to ask
              questions about your cycle.
            </p>
            <Link
              href="/settings/ai"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
            >
              Configure Provider
            </Link>
          </section>
        ) : (
          <>
            {errorMessage ? (
              <div className="rounded-[24px] border border-[var(--danger)] bg-[var(--surface)] p-3 text-sm text-[var(--danger)]">
                {errorMessage}
              </div>
            ) : null}
            {statusMessage ? (
              <div className="rounded-[24px] border border-[var(--positive)] bg-[var(--surface)] p-3 text-sm text-[var(--positive)]">
                {statusMessage}
              </div>
            ) : null}
            <div className="flex flex-col gap-3">
              {turns.map((turn) => (
                <div
                  key={turn.id}
                  className={`max-w-[85%] rounded-[24px] border p-4 text-sm break-words ${
                    turn.role === 'user'
                      ? 'self-end border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                      : 'self-start border-[var(--border-subtle)] bg-[var(--surface)]'
                  }`}
                >
                  <p>{turn.content}</p>
                  {turn.draft ? (
                    <div className="mt-3 rounded-[16px] border border-[var(--accent)] bg-[var(--bg)] p-3 text-[var(--text-primary)]">
                      <p className="font-bold">
                        {formatMoney(turn.draft.amount_minor, turn.draft.currency_code)}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          if (turn.draft) void handleConfirmDraft(turn.draft);
                        }}
                        className="mt-2 min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)]"
                      >
                        Confirm & Save
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
            <form onSubmit={(e) => void handleSend(e)} className="flex gap-2">
              <input
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask Kira about budgets, Safe-to-Spend, or record a transaction..."
                className="min-h-[44px] flex-1 rounded-[16px] border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm"
              />
              <button
                type="submit"
                className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
              >
                Send
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
