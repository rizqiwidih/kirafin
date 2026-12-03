import { strFromU8, strToU8, unzlibSync } from 'fflate';
import { formatMoney } from '../../math/money';
import type { TxType } from '../../types/domain';
import {
  computeStatementDedupeHash,
  type ExportableLedgerRow,
  type ImportedStatementRow,
  normalizeStatementAmountMinor,
  normalizeStatementDate,
} from './types';

function extractTextOperatorsFromStreamText(streamText: string): string {
  const chunks: string[] = [];
  const regex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
  for (const match of streamText.matchAll(regex)) {
    if (match[1]) {
      chunks.push(match[1].replace(/\\([()\\])/g, '$1'));
    } else if (match[2]) {
      for (const inner of match[2].matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)) {
        chunks.push((inner[1] ?? '').replace(/\\([()\\])/g, '$1'));
      }
    }
  }
  return chunks.join('\n');
}

export function extractTextFromPdfBytes(pdfBytes: Uint8Array): {
  readonly extractedText: string;
  readonly isEncrypted: boolean;
} {
  const latin1 = Array.from(pdfBytes, (b) => String.fromCharCode(b)).join('');
  if (latin1.includes('/Encrypt')) {
    return { extractedText: '', isEncrypted: true };
  }

  const textParts: string[] = [];
  const streamRegex = /stream\r?\n([\s\S]*?)endstream/g;
  for (const match of latin1.matchAll(streamRegex)) {
    const rawStreamStr = match[1] ?? '';
    const streamBytes = new Uint8Array(rawStreamStr.length);
    for (let i = 0; i < rawStreamStr.length; i += 1) {
      streamBytes[i] = rawStreamStr.charCodeAt(i);
    }

    let decodedStr = rawStreamStr;
    try {
      const inflated = unzlibSync(streamBytes);
      decodedStr = strFromU8(inflated);
    } catch {
      // Uncompressed PDF content stream.
    }
    const opsText = extractTextOperatorsFromStreamText(decodedStr);
    if (opsText.trim()) {
      textParts.push(opsText);
    }
  }

  return {
    extractedText: textParts.join('\n').trim() || latin1,
    isEncrypted: false,
  };
}

// Parses Indonesian Bank e-statement text rows (BCA, Mandiri, BRI, BNI tabular lines).
export function parseIndonesianBankPdfText(
  rawText: string,
  defaultYear = new Date().getUTCFullYear(),
): ImportedStatementRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const lowerAll = rawText.toLowerCase();
  const bankTag = lowerAll.includes('mandiri')
    ? 'Mandiri'
    : lowerAll.includes('bri')
      ? 'BRI'
      : lowerAll.includes('bni')
        ? 'BNI'
        : 'BCA';

  const rows: ImportedStatementRow[] = [];
  const rowPattern =
    /^(\d{2}\/\d{2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2})\s+(.+?)\s+(?:Rp\.?\s*)?([0-9][0-9.,]+)(?:\s+(DB|CR))?$/i;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const match = rowPattern.exec(line);
    if (!match?.[1] || !match[2] || !match[3]) continue;

    const rawDateToken = match[1].length === 5 ? `${match[1]}/${defaultYear}` : match[1];
    const occurredAt = normalizeStatementDate(rawDateToken);
    const amountMinor = normalizeStatementAmountMinor(match[3]);
    if (!occurredAt || !amountMinor) continue;

    const directionFlag = (match[4] ?? 'DB').toUpperCase();
    const txType: TxType = directionFlag === 'CR' ? 'income' : 'expense';
    const description = match[2].trim().slice(0, 120);

    rows.push({
      rowIndex: i + 1,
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
      bankTag,
    });
  }

  return rows;
}

function escapePdfLiteral(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

// Builds a self-contained single-page PDF 1.4 monthly report without external PDF binaries.
export function generateMonthlyReportPdfBytes(params: {
  readonly workspaceName: string;
  readonly cycleLabel: string;
  readonly totalIncomeMinor: number;
  readonly totalExpenseMinor: number;
  readonly rows: readonly ExportableLedgerRow[];
}): Uint8Array {
  const headerLines = [
    `Kirafin Monthly Statement - ${params.workspaceName}`,
    `Cycle: ${params.cycleLabel}`,
    `Income: ${formatMoney(params.totalIncomeMinor, 'IDR')} | Expense: ${formatMoney(params.totalExpenseMinor, 'IDR')}`,
    '------------------------------------------------------------',
    ...params.rows
      .slice(0, 32)
      .map(
        (r) =>
          `${r.occurredAt.slice(0, 10)} | ${r.type.toUpperCase()} | ${formatMoney(r.amountMinor, r.currencyCode)} | ${r.merchantName || r.note || r.categoryName}`,
      ),
  ];

  const streamBodyLines = ['BT', '/F1 10 Tf', '40 760 Td', '15 TL'];
  for (const line of headerLines) {
    streamBodyLines.push(`(${escapePdfLiteral(line.slice(0, 92))}) Tj T*`);
  }
  streamBodyLines.push('ET');
  const streamContent = streamBodyLines.join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdfStr = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdfStr.length);
    pdfStr += obj;
  }

  const xrefOffset = pdfStr.length;
  pdfStr += `xref\n0 ${objects.length + 1}\n`;
  pdfStr += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdfStr += `${String(offsets[i] ?? 0).padStart(10, '0')} 00000 n \n`;
  }
  pdfStr += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return strToU8(pdfStr);
}
