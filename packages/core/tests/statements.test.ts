import { describe, expect, it } from 'vitest';
import {
  exportTransactionsToCsv,
  exportTransactionsToXlsxBytes,
  extractTextFromPdfBytes,
  generateMonthlyReportPdfBytes,
  parseCsvStatementRows,
  parseIndonesianBankPdfText,
  parseXlsxStatementBytes,
} from '../src';

describe('@kirafin/core CSV, XLSX, and Indonesian Bank PDF statements', () => {
  it('parses semicolon/comma CSV files and exports UTF-8 BOM CSV cleanly', () => {
    const csv = [
      'Date;Description;Amount;Type',
      '2026-12-01;Kopi Kenangan;Rp 28.000;DB',
      '2026-12-02;Salary ACME;8500000;CR',
    ].join('\n');

    const imported = parseCsvStatementRows(csv);
    expect(imported).toHaveLength(2);
    expect(imported[0]?.amountMinor).toBe(28_000);
    expect(imported[0]?.type).toBe('expense');
    expect(imported[1]?.type).toBe('income');

    const exportedCsv = exportTransactionsToCsv([
      {
        id: 'tx-1',
        occurredAt: '2026-12-01T00:00:00.000Z',
        walletName: 'BCA',
        categoryName: 'Food',
        type: 'expense',
        amountMinor: 28_000,
        feeMinor: 0,
        currencyCode: 'IDR',
        merchantName: 'Kopi',
        note: 'Latte',
        source: 'manual',
      },
    ]);
    expect(exportedCsv.startsWith('\uFEFF')).toBe(true);
    expect(exportedCsv).toContain('28000');
  });

  it('parses quoted CSV fields with negative amounts and extracts generated PDF text', () => {
    const csv = ['Date,Description,Amount', '2026-12-01,"Kopi, Kenangan",-28000'].join('\n');
    const imported = parseCsvStatementRows(csv);
    expect(imported).toHaveLength(1);
    expect(imported[0]?.description).toBe('Kopi, Kenangan');
    expect(imported[0]?.type).toBe('expense');
    expect(imported[0]?.amountMinor).toBe(28_000);

    const pdfBytes = generateMonthlyReportPdfBytes({
      workspaceName: 'Personal',
      cycleLabel: '2026-12',
      totalIncomeMinor: 0,
      totalExpenseMinor: 145_000,
      rows: [
        {
          id: 'tx-1',
          occurredAt: '2026-12-01T00:00:00.000Z',
          walletName: 'Mandiri',
          categoryName: 'Groceries',
          type: 'expense',
          amountMinor: 145_000,
          feeMinor: 0,
          currencyCode: 'IDR',
          merchantName: 'Superindo',
          note: '',
          source: 'manual',
        },
      ],
    });
    const extracted = extractTextFromPdfBytes(pdfBytes);
    expect(extracted.isEncrypted).toBe(false);
    expect(extracted.extractedText).toContain('Superindo');
    expect(extracted.extractedText).toContain('Kirafin Monthly Statement');
  });

  it('round-trips standard XLSX OOXML workbooks and computes stable dedupe hashes', () => {
    const sampleRows = [
      {
        id: 'tx-1',
        occurredAt: '2026-12-01T00:00:00.000Z',
        walletName: 'Mandiri',
        categoryName: 'Groceries',
        type: 'expense' as const,
        amountMinor: 145_000,
        feeMinor: 0,
        currencyCode: 'IDR',
        merchantName: 'Superindo',
        note: 'Weekly groceries',
        source: 'manual',
      },
    ];
    const xlsxBytes = exportTransactionsToXlsxBytes(sampleRows);
    const parsedBack = parseXlsxStatementBytes(xlsxBytes);

    expect(parsedBack).toHaveLength(1);
    expect(parsedBack[0]?.amountMinor).toBe(145_000);
    expect(parsedBack[0]?.description).toBe('Superindo');
    expect(parsedBack[0]?.dedupeHash).toMatch(/^stmt_[0-9a-f]{16}$/);
    // Re-parsing the same bytes must produce the same dedupe hash.
    expect(parseXlsxStatementBytes(xlsxBytes)[0]?.dedupeHash).toBe(parsedBack[0]?.dedupeHash);
  });

  it('parses BCA/Mandiri/BRI/BNI tabular e-statement text and generates printable PDF bytes', () => {
    const bankText = [
      'BANK BCA E-STATEMENT',
      '01/12/2026 QRIS KOPI KENANGAN 28.000 DB',
      '02/12/2026 TRANSFER MASUK GAJI 8.500.000 CR',
    ].join('\n');

    const parsedPdfRows = parseIndonesianBankPdfText(bankText, 2026);
    expect(parsedPdfRows).toHaveLength(2);
    expect(parsedPdfRows[0]?.bankTag).toBe('BCA');
    expect(parsedPdfRows[0]?.amountMinor).toBe(28_000);
    expect(parsedPdfRows[1]?.type).toBe('income');
    expect(parsedPdfRows[1]?.amountMinor).toBe(8_500_000);

    const pdfBytes = generateMonthlyReportPdfBytes({
      workspaceName: 'Personal Finance',
      cycleLabel: '2026-12',
      totalIncomeMinor: 8_500_000,
      totalExpenseMinor: 28_000,
      rows: [],
    });
    const pdfPrefix = String.fromCharCode(...pdfBytes.slice(0, 8));
    expect(pdfPrefix).toBe('%PDF-1.4');
  });
});
