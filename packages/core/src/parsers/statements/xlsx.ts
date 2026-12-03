import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { TxType } from '../../types/domain';
import {
  computeStatementDedupeHash,
  type ExportableLedgerRow,
  type ImportedStatementRow,
  normalizeStatementAmountMinor,
  normalizeStatementDate,
} from './types';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(raw: string): string {
  return raw
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function columnLetters(colIndexZeroBased: number): string {
  let n = colIndexZeroBased + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

export function exportTransactionsToXlsxBytes(rows: readonly ExportableLedgerRow[]): Uint8Array {
  const sheetRows: string[][] = [
    [
      'Date',
      'Wallet',
      'Category',
      'Type',
      'Amount Minor',
      'Fee Minor',
      'Currency',
      'Merchant',
      'Note',
    ],
    ...rows.map((r) => [
      r.occurredAt.slice(0, 10),
      r.walletName,
      r.categoryName,
      r.type,
      String(r.amountMinor),
      String(r.feeMinor),
      r.currencyCode,
      r.merchantName,
      r.note,
    ]),
  ];

  const rowsXml = sheetRows
    .map((cells, rowIdx) => {
      const rowNum = rowIdx + 1;
      const cellXml = cells
        .map((val, colIdx) => {
          const ref = `${columnLetters(colIdx)}${rowNum}`;
          const isNumericCell = rowIdx > 0 && (colIdx === 4 || colIdx === 5);
          if (isNumericCell) {
            return `<c r="${ref}"><v>${escapeXml(val)}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellXml}</row>`;
    })
    .join('');

  const worksheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>';

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="Kirafin Ledger" sheetId="1" r:id="rId1"/></sheets>' +
    '</workbook>';

  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '</Relationships>';

  return zipSync({
    '[Content_Types].xml': strToU8(contentTypesXml),
    '_rels/.rels': strToU8(rootRelsXml),
    'xl/workbook.xml': strToU8(workbookXml),
    'xl/_rels/workbook.xml.rels': strToU8(workbookRelsXml),
    'xl/worksheets/sheet1.xml': strToU8(worksheetXml),
  });
}

function parseSharedStrings(xml: string): string[] {
  const out: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  for (const match of xml.matchAll(siRegex)) {
    const inner = match[1] ?? '';
    const texts = Array.from(inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)).map((m) =>
      unescapeXml(m[1] ?? ''),
    );
    out.push(texts.join(''));
  }
  return out;
}

export function parseXlsxStatementBytes(bytes: Uint8Array): ImportedStatementRow[] {
  let archive: Record<string, Uint8Array>;
  try {
    archive = unzipSync(bytes);
  } catch {
    return [];
  }

  const sheetBytes = archive['xl/worksheets/sheet1.xml'];
  if (!sheetBytes) return [];

  const sharedStringsXml = archive['xl/sharedStrings.xml']
    ? strFromU8(archive['xl/sharedStrings.xml'])
    : '';
  const sharedStrings = sharedStringsXml ? parseSharedStrings(sharedStringsXml) : [];
  const sheetXml = strFromU8(sheetBytes);

  const tableRows: string[][] = [];
  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const rowInner = rowMatch[1] ?? '';
    const cellValues: string[] = [];
    for (const cellMatch of rowInner.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1] ?? '';
      const cellBody = cellMatch[2] ?? '';
      const typeAttr = /\bt="([^"]+)"/.exec(attrs)?.[1] ?? '';
      if (typeAttr === 'inlineStr') {
        const inlineTxt = /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(cellBody)?.[1] ?? '';
        cellValues.push(unescapeXml(inlineTxt));
      } else if (typeAttr === 's') {
        const idx = Number.parseInt(/<v>([^<]+)<\/v>/.exec(cellBody)?.[1] ?? '-1', 10);
        cellValues.push(sharedStrings[idx] ?? '');
      } else {
        const rawVal = /<v>([^<]+)<\/v>/.exec(cellBody)?.[1] ?? '';
        cellValues.push(unescapeXml(rawVal));
      }
    }
    if (cellValues.length > 0) {
      tableRows.push(cellValues);
    }
  }

  if (tableRows.length < 2) return [];
  const headers = (tableRows[0] ?? []).map((h) => h.toLowerCase());
  const dateCol = headers.findIndex((h) => h.includes('date') || h.includes('tanggal'));
  const descCol = headers.findIndex(
    (h) =>
      h.includes('merchant') ||
      h.includes('desc') ||
      h.includes('note') ||
      h.includes('keterangan'),
  );
  const amountCol = headers.findIndex((h) => h.includes('amount') || h.includes('nominal'));
  const typeCol = headers.findIndex((h) => h.includes('type') || h.includes('tipe'));

  if (dateCol < 0 || amountCol < 0) return [];

  const imported: ImportedStatementRow[] = [];
  for (let i = 1; i < tableRows.length; i += 1) {
    const row = tableRows[i] ?? [];
    const occurredAt = normalizeStatementDate(row[dateCol] ?? '');
    const amountMinor = normalizeStatementAmountMinor(row[amountCol] ?? '');
    if (!occurredAt || !amountMinor) continue;

    const rawType = (row[typeCol] ?? '').toLowerCase();
    const txType: TxType = rawType.includes('income')
      ? 'income'
      : rawType.includes('transfer')
        ? 'transfer'
        : 'expense';

    const description = (row[descCol] ?? 'XLSX Import Row').slice(0, 120);
    imported.push({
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
      bankTag: 'XLSX',
    });
  }

  return imported;
}
