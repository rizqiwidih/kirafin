'use client';

import {
  type ExportableLedgerRow,
  exportTransactionsToCsv,
  exportTransactionsToXlsxBytes,
  extractTextFromPdfBytes,
  formatMoney,
  generateMonthlyReportPdfBytes,
  type ImportedStatementRow,
  parseCsvStatementRows,
  parseIndonesianBankPdfText,
  parseXlsxStatementBytes,
} from '@kirafin/core';
import Link from 'next/link';
import { type ChangeEvent, useCallback, useEffect, useState } from 'react';
import { createWebRepository } from '../../db/repository';
import { getWebDb } from '../../db/schema';

export default function WebImportExportPage() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [walletId, setWalletId] = useState<string | null>(null);
  const [wallets, setWallets] = useState<Array<{ id: string; name: string }>>([]);
  const [exportRows, setExportRows] = useState<ExportableLedgerRow[]>([]);
  const [previewRows, setPreviewRows] = useState<ImportedStatementRow[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadLedger = useCallback(async () => {
    const repo = createWebRepository();
    const ws = (await repo.listWorkspaces())[0];
    if (!ws) return;
    setWorkspaceId(ws.id);
    const db = getWebDb();
    const [wallets, txs, cats] = await Promise.all([
      repo.listWallets({ workspaceId: ws.id, role: 'owner', userId: 'local-owner' }),
      repo.listTransactions({ workspaceId: ws.id, role: 'owner', userId: 'local-owner' }),
      db.categories.where('workspaceId').equals(ws.id).toArray(),
    ]);
    setWallets(wallets.map((w) => ({ id: w.id, name: w.name })));
    setWalletId((current) =>
      current && wallets.some((w) => w.id === current) ? current : (wallets[0]?.id ?? null),
    );
    const wMap = new Map(wallets.map((w) => [w.id, w.name]));
    const cMap = new Map(cats.map((c) => [c.id, c.name]));

    setExportRows(
      txs.map((t) => ({
        id: t.id,
        occurredAt: t.occurredAt,
        walletName: wMap.get(t.walletId) ?? 'Wallet',
        categoryName: t.categoryId ? (cMap.get(t.categoryId) ?? 'Uncategorized') : 'Uncategorized',
        type: t.type,
        amountMinor: t.amountMinor,
        feeMinor: t.feeMinor,
        currencyCode: t.currencyCode,
        merchantName: t.merchantName ?? '',
        note: t.note ?? '',
        source: t.source,
      })),
    );
  }, []);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger]);

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.xlsx')) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setPreviewRows(parseXlsxStatementBytes(bytes));
    } else if (lower.endsWith('.pdf')) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const res = extractTextFromPdfBytes(bytes);
      setPreviewRows(parseIndonesianBankPdfText(res.extractedText));
    } else {
      const txt = await file.text();
      setPreviewRows(parseCsvStatementRows(txt));
    }
  }

  async function handleCommitPreview() {
    if (!workspaceId || !walletId) {
      setErrorMessage('Choose a wallet before importing.');
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    const repo = createWebRepository();
    try {
      const existing = await getWebDb()
        .transactions.where('workspaceId')
        .equals(workspaceId)
        .toArray();
      const seenHashes = new Set(
        existing.map((tx) => tx.dedupeHash).filter((hash): hash is string => Boolean(hash)),
      );

      let imported = 0;
      let skipped = 0;
      for (const row of previewRows) {
        if (row.dedupeHash) {
          if (seenHashes.has(row.dedupeHash)) {
            skipped += 1;
            continue;
          }
          seenHashes.add(row.dedupeHash);
        }
        await repo.recordTransactionWithOutbox({
          workspaceId,
          walletId,
          type: row.type,
          amountMinor: row.amountMinor,
          occurredAt: row.occurredAt,
          merchantName: row.description,
          note: `Imported (${row.bankTag})`,
          source:
            row.bankTag === 'XLSX'
              ? 'import_xlsx'
              : row.bankTag === 'CSV'
                ? 'import_csv'
                : 'import_pdf',
          dedupeHash: row.dedupeHash,
          createdBy: 'local-owner',
        });
        imported += 1;
      }
      setStatusMessage(
        skipped > 0
          ? `Imported ${imported} rows, skipped ${skipped} duplicates.`
          : `Imported ${imported} rows.`,
      );
      setPreviewRows([]);
      await loadLedger();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Import failed.');
    }
  }

  function downloadBlob(blobPart: BlobPart, fileName: string, mime: string) {
    const url = URL.createObjectURL(new Blob([blobPart], { type: mime }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleExport(fmt: 'csv' | 'xlsx' | 'pdf' | 'json') {
    const stamp = new Date().toISOString().slice(0, 10);
    if (fmt === 'csv') {
      downloadBlob(
        exportTransactionsToCsv(exportRows),
        `kirafin-${stamp}.csv`,
        'text/csv;charset=utf-8',
      );
    } else if (fmt === 'json') {
      downloadBlob(
        JSON.stringify({ exportedAt: new Date().toISOString(), rows: exportRows }, null, 2),
        `kirafin-${stamp}.json`,
        'application/json',
      );
    } else if (fmt === 'xlsx') {
      const bytes = exportTransactionsToXlsxBytes(exportRows);
      downloadBlob(
        new Uint8Array(bytes).buffer,
        `kirafin-${stamp}.xlsx`,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
    } else {
      const income = exportRows
        .filter((r) => r.type === 'income')
        .reduce((s, r) => s + r.amountMinor, 0);
      const expense = exportRows
        .filter((r) => r.type === 'expense')
        .reduce((s, r) => s + r.amountMinor, 0);
      const pdfBytes = generateMonthlyReportPdfBytes({
        workspaceName: 'Kirafin',
        cycleLabel: stamp,
        totalIncomeMinor: income,
        totalExpenseMinor: expense,
        rows: exportRows,
      });
      downloadBlob(
        new Uint8Array(pdfBytes).buffer,
        `kirafin-report-${stamp}.pdf`,
        'application/pdf',
      );
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div>
            <p className="font-serif-accent text-lg text-[var(--accent-text)]">
              Bring it in, take it out.
            </p>
            <h1 className="text-lg font-bold">Import & Export</h1>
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
        {statusMessage ? (
          <div className="rounded-[24px] border border-[var(--positive)] bg-[var(--surface)] p-3 text-sm text-[var(--positive)]">
            {statusMessage}
          </div>
        ) : null}
        {errorMessage ? (
          <div className="rounded-[24px] border border-[var(--danger)] bg-[var(--surface)] p-3 text-sm text-[var(--danger)]">
            {errorMessage}
          </div>
        ) : null}

        <section className="flex flex-col gap-3 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
          <h2 className="text-base font-bold">Import Statements (CSV, XLSX, Bank PDF)</h2>
          <input
            aria-label="Upload statement file"
            type="file"
            accept=".csv,.xlsx,.pdf"
            onChange={(e) => void handleFileUpload(e)}
            className="min-h-[44px] text-sm"
          />
          <label className="flex flex-col gap-1 text-sm">
            Import into wallet
            <select
              aria-label="Import wallet"
              value={walletId ?? ''}
              onChange={(e) => setWalletId(e.target.value || null)}
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3"
            >
              {wallets.length === 0 ? <option value="">No wallets</option> : null}
              {wallets.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>
                  {wallet.name}
                </option>
              ))}
            </select>
          </label>
          {previewRows.length > 0 ? (
            <div className="flex flex-col gap-2">
              {previewRows.map((row) => (
                <div
                  key={`${row.rowIndex}-${row.dedupeHash}`}
                  className="flex justify-between border-b border-[var(--border-subtle)] py-2 text-xs"
                >
                  <span>
                    {row.occurredAt.slice(0, 10)} | {row.description}
                  </span>
                  <span className="font-bold">{formatMoney(row.amountMinor, 'IDR')}</span>
                </div>
              ))}
              <button
                type="button"
                onClick={() => void handleCommitPreview()}
                className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
              >
                Import Selected Rows
              </button>
            </div>
          ) : null}
        </section>

        <section className="flex flex-col gap-3 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
          <h2 className="text-base font-bold">Export Ledger ({exportRows.length} rows)</h2>
          <div className="flex flex-wrap gap-2">
            {(['csv', 'xlsx', 'pdf', 'json'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => handleExport(fmt)}
                className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-4 text-sm font-semibold"
              >
                Export {fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
