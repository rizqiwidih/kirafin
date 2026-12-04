'use client';

import {
  formatMoney,
  matchAutoCategoryRule,
  parseLocalReceiptOrTransferText,
  type WalletEntity,
} from '@kirafin/core';
import Link from 'next/link';
import { type ChangeEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { createWebRepository } from '../../db/repository';
import { useTesseractOcr } from '../../hooks/useTesseractOcr';
import { useWebSpeech } from '../../hooks/useWebSpeech';

const LOCAL_USER_ID = 'local-owner';

export default function WebQuickAddPage() {
  const [activeTab, setActiveTab] = useState<'voice' | 'scan'>('voice');
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [wallets, setWallets] = useState<WalletEntity[]>([]);
  const [selectedWalletId, setSelectedWalletId] = useState<string>('');
  const [destinationWalletId, setDestinationWalletId] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    isListening,
    transcript,
    parsedDraft: voiceDraft,
    errorMessage: voiceError,
    startListening,
    stopListening,
    updateTranscript,
  } = useWebSpeech('id-ID');

  const { isScanning, rawText, setRawText, errorMessage: ocrError, scanFile } = useTesseractOcr();

  const loadWorkspace = useCallback(async () => {
    const repo = createWebRepository();
    let list = await repo.listWorkspaces();
    if (list.length === 0) {
      const created = await repo.createWorkspaceWithDefaults({
        name: 'Personal Finance',
        type: 'personal',
        locale: 'en',
        userId: LOCAL_USER_ID,
      });
      await repo.ensureCreatorMembership({
        workspaceId: created.workspace.id,
        userId: LOCAL_USER_ID,
        role: 'owner',
      });
      list = [created.workspace];
    }
    const ws = list[0];
    if (!ws) return;
    setWorkspaceId(ws.id);
    const wsWallets = await repo.listWallets({
      workspaceId: ws.id,
      role: 'owner',
      userId: LOCAL_USER_ID,
    });
    setWallets(wsWallets);
    if (!selectedWalletId && wsWallets[0]) {
      setSelectedWalletId(wsWallets[0].id);
    }
  }, [selectedWalletId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const receiptDraft = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseLocalReceiptOrTransferText(rawText);
  }, [rawText]);

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    await scanFile(file);
  }

  async function handleSaveVoice() {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!workspaceId || !voiceDraft || !selectedWalletId) {
      setErrorMessage('Enter or dictate a valid amount and select a wallet.');
      return;
    }
    const repo = createWebRepository();
    const rules = await (await import('../../db/schema'))
      .getWebDb()
      .autoCategoryRules.where('workspaceId')
      .equals(workspaceId)
      .toArray();
    const catMatch = matchAutoCategoryRule(voiceDraft.note, rules);

    await repo.recordTransactionWithOutbox({
      workspaceId,
      walletId: selectedWalletId,
      categoryId: catMatch?.categoryId ?? null,
      type: voiceDraft.txType,
      amountMinor: voiceDraft.amountMinor,
      merchantName: voiceDraft.note,
      note: `Voice: ${voiceDraft.rawTranscript}`,
      source: 'voice_local',
      createdBy: LOCAL_USER_ID,
    });
    setStatusMessage(
      `Saved ${formatMoney(voiceDraft.amountMinor, voiceDraft.currencyCode)} (${voiceDraft.note}).`,
    );
    updateTranscript('');
  }

  async function handleSaveScan() {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!workspaceId || !receiptDraft || !selectedWalletId) {
      setErrorMessage('Scan a receipt image or paste valid receipt text first.');
      return;
    }
    if (
      receiptDraft.txType === 'transfer' &&
      (!destinationWalletId || destinationWalletId === selectedWalletId)
    ) {
      setErrorMessage('Choose a destination wallet for this transfer proof.');
      return;
    }
    const repo = createWebRepository();
    await repo.recordTransactionWithOutbox({
      workspaceId,
      walletId: selectedWalletId,
      counterpartyWalletId: receiptDraft.txType === 'transfer' ? destinationWalletId : null,
      categoryId: null,
      type: receiptDraft.txType,
      // Parsed totals already include the admin fee; adding it again double counts.
      amountMinor: receiptDraft.totalMinor,
      feeMinor: 0,
      merchantName: receiptDraft.merchantName ?? 'Scanned Receipt',
      note: receiptDraft.referenceCode
        ? `Ref ${receiptDraft.referenceCode}`
        : 'Local Tesseract OCR',
      source: 'receipt_ocr',
      dedupeHash: receiptDraft.dedupeHash,
      createdBy: LOCAL_USER_ID,
    });
    setStatusMessage(
      `Saved ${formatMoney(receiptDraft.totalMinor, receiptDraft.currencyCode)} from local OCR.`,
    );
    setRawText('');
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div>
            <p className="font-serif-accent text-lg text-[var(--accent-text)]">
              Capture it before it fades.
            </p>
            <h1 className="text-lg font-bold tracking-tight">Quick Capture (Voice & Local OCR)</h1>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
          >
            Dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-5 py-6">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('voice')}
            className={`min-h-[44px] cursor-pointer rounded-full border px-4 text-sm font-semibold ${
              activeTab === 'voice'
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                : 'border-[var(--border-control)] bg-[var(--surface)]'
            }`}
          >
            Voice Capture
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className={`min-h-[44px] cursor-pointer rounded-full border px-4 text-sm font-semibold ${
              activeTab === 'scan'
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                : 'border-[var(--border-control)] bg-[var(--surface)]'
            }`}
          >
            Receipt & Proof OCR
          </button>
        </div>

        {statusMessage ? (
          <div className="rounded-[24px] border border-[var(--positive)] bg-[var(--surface)] p-3 text-sm text-[var(--positive)]">
            {statusMessage}
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[24px] border border-[var(--danger)] bg-[var(--surface)] p-3 text-sm text-[var(--danger)]"
          >
            {errorMessage}
          </div>
        ) : null}

        {wallets.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="quick-wallet"
              className="text-xs font-semibold uppercase text-[var(--text-muted)]"
            >
              Target Wallet
            </label>
            <select
              id="quick-wallet"
              value={selectedWalletId}
              onChange={(e) => setSelectedWalletId(e.target.value)}
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {receiptDraft?.txType === 'transfer' && wallets.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="quick-destination-wallet"
              className="text-xs font-semibold uppercase text-[var(--text-muted)]"
            >
              Destination Wallet
            </label>
            <select
              id="quick-destination-wallet"
              value={destinationWalletId}
              onChange={(e) => setDestinationWalletId(e.target.value)}
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface)] px-3 text-sm"
            >
              <option value="">Choose destination</option>
              {wallets
                .filter((wallet) => wallet.id !== selectedWalletId)
                .map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
            </select>
          </div>
        ) : null}

        {activeTab === 'voice' ? (
          <section className="flex flex-col gap-4 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[var(--text-secondary)]">
                Speak or type phrases such as &quot;makan siang 45rb&quot; or &quot;lunch 12.50
                cash&quot;.
              </p>
              <button
                type="button"
                onClick={isListening ? stopListening : startListening}
                className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
              >
                {isListening ? 'Stop Microphone' : 'Start Speech Input'}
              </button>
            </div>
            {voiceError ? <p className="text-sm text-[var(--danger)]">{voiceError}</p> : null}
            <textarea
              aria-label="Voice transcript"
              rows={3}
              value={transcript}
              onChange={(e) => updateTranscript(e.target.value)}
              placeholder="Dictated text or manual slang input..."
              className="rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] p-3 text-sm"
            />
            {voiceDraft ? (
              <div className="rounded-[24px] border border-[var(--accent)] bg-[var(--surface-elevated)] p-4">
                <p className="tabular-nums text-2xl font-bold">
                  {formatMoney(voiceDraft.amountMinor, voiceDraft.currencyCode)}
                </p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Type: {voiceDraft.txType} | Note: {voiceDraft.note}
                </p>
                <button
                  type="button"
                  onClick={() => void handleSaveVoice()}
                  className="mt-3 min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
                >
                  Confirm & Save
                </button>
              </div>
            ) : null}
          </section>
        ) : (
          <section className="flex flex-col gap-4 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
            <label htmlFor="ocr-upload" className="text-sm font-semibold">
              Upload Receipt or Transfer Screenshot (Tesseract.js Local OCR)
            </label>
            <input
              id="ocr-upload"
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileSelect(e)}
              className="min-h-[44px] text-sm"
            />
            {isScanning ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Running local OCR in browser...
              </p>
            ) : null}
            {ocrError ? <p className="text-sm text-[var(--danger)]">{ocrError}</p> : null}
            <textarea
              aria-label="OCR extracted text"
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Extracted OCR text appears here (or paste sample receipt lines)..."
              className="rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] p-3 text-sm"
            />
            {receiptDraft ? (
              <div className="rounded-[24px] border border-[var(--accent)] bg-[var(--surface-elevated)] p-4">
                <p className="tabular-nums text-2xl font-bold">
                  {formatMoney(receiptDraft.totalMinor, receiptDraft.currencyCode)}
                </p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Merchant: {receiptDraft.merchantName ?? 'Unknown'} | Fee:{' '}
                  {formatMoney(receiptDraft.adminFeeMinor, receiptDraft.currencyCode)}
                </p>
                <button
                  type="button"
                  onClick={() => void handleSaveScan()}
                  className="mt-3 min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
                >
                  Confirm & Save
                </button>
              </div>
            ) : null}
          </section>
        )}
      </main>
    </div>
  );
}
