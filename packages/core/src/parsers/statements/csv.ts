import type { TxType } from '../../types/domain';
import {
  computeStatementDedupeHash,
  type ExportableLedgerRow,
  type ImportedStatementRow,
  normalizeStatementAmountMinor,
  normalizeStatementDate,
} from './types';

function splitCsvLine(line: string, delimiter: ',' | ';'): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i] ?? '';
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function escapeCsvCell(value: string): string {
  if (value.includes('"') || value.includes(',') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function inferTxType(rawType: string, rawAmount: string): TxType | null {
  const type = rawType.toLowerCase();
  if (type.includes('cr') || type.includes('credit') || type.includes('kredit')) return 'income';
  if (type.includes('income') || type.includes('masuk')) return 'income';
  if (type.includes('transfer')) return 'transfer';
  if (
    type.includes('db') ||
    type.includes('debit') ||
    type.includes('expense') ||
    type.includes('keluar')
  ) {
    return 'expense';
  }

  const amount = rawAmount.trim();
  if (amount.startsWith('-')) return 'expense';
  if (amount.startsWith('+')) return 'income';
  return null;
}

export function parseCsvStatementRows(csvText: string): ImportedStatementRow[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const headerLine = lines[0] ?? '';
  const delimiter: ',' | ';' =
    headerLine.split(';').length > headerLine.split(',').length ? ';' : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase());

  const dateCol = headers.findIndex((h) => h.includes('date') || h.includes('tanggal'));
  const descCol = headers.findIndex(
    (h) =>
      h.includes('desc') ||
      h.includes('keterangan') ||
      h.includes('note') ||
      h.includes('merchant') ||
      h.includes('uraian'),
  );
  const amountCol = headers.findIndex(
    (h) =>
      h.includes('amount') || h.includes('nominal') || h.includes('jumlah') || h.includes('nilai'),
  );
  const typeCol = headers.findIndex(
    (h) =>
      h.includes('type') ||
      h.includes('tipe') ||
      h.includes('db/cr') ||
      h.includes('dbcr') ||
      h.includes('debit/kredit') ||
      h.includes('mutasi'),
  );

  if (dateCol < 0 || amountCol < 0) {
    return [];
  }

  const parsedRows: ImportedStatementRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i] ?? '', delimiter);
    const occurredAt = normalizeStatementDate(cells[dateCol] ?? '');
    const rawAmount = cells[amountCol] ?? '';
    const amountMinor = normalizeStatementAmountMinor(rawAmount);
    if (!occurredAt || !amountMinor) continue;

    const rawType = cells[typeCol >= 0 ? typeCol : -1] ?? '';
    const txType = inferTxType(rawType, rawAmount);
    if (!txType) continue;

    const description = (cells[descCol] ?? 'CSV Import Row').slice(0, 120);
    parsedRows.push({
      rowIndex: i,
      occurredAt,
      type: txType,
      amountMinor,
      currencyCode: 'IDR',
      description,
      dedupeHash: computeStatementDedupeHash({
        occurredAt,
        type: txType,
        amountMinor,
        description,
      }),
      bankTag: 'CSV',
    });
  }

  return parsedRows;
}

export function exportTransactionsToCsv(rows: readonly ExportableLedgerRow[]): string {
  const header = [
    'id',
    'occurred_at',
    'wallet',
    'category',
    'type',
    'amount_minor',
    'fee_minor',
    'currency',
    'merchant',
    'note',
    'source',
  ].join(',');

  const body = rows.map((row) =>
    [
      row.id,
      row.occurredAt,
      row.walletName,
      row.categoryName,
      row.type,
      String(row.amountMinor),
      String(row.feeMinor),
      row.currencyCode,
      row.merchantName,
      row.note,
      row.source,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  // Prefix UTF-8 BOM so Indonesian Excel opens UTF-8 characters without mojibake.
  return `\uFEFF${[header, ...body].join('\n')}`;
}
