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
      h.includes('merchant'),
  );
  const amountCol = headers.findIndex((h) => h.includes('amount') || h.includes('nominal'));
  const typeCol = headers.findIndex(
    (h) => h.includes('type') || h.includes('db/cr') || h.includes('tipe'),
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

    const rawType = (cells[typeCol] ?? '').toLowerCase();
    let txType: TxType = rawAmount.trim().startsWith('-') ? 'expense' : 'expense';
    if (rawType.includes('cr') || rawType.includes('income') || rawType.includes('masuk')) {
      txType = 'income';
    } else if (rawType.includes('transfer')) {
      txType = 'transfer';
    } else if (
      rawType.includes('db') ||
      rawType.includes('expense') ||
      rawType.includes('keluar')
    ) {
      txType = 'expense';
    } else if (typeCol < 0 && !rawAmount.trim().startsWith('-')) {
      txType = 'expense';
    }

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
