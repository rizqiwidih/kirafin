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
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useCategoriesQuery,
  useInvalidateWorkspace,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { useSessionStore } from '../../src/stores';

export default function ImportExportScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const workspaces = useSessionStore((s) => s.workspaces);
  const userId = useSessionStore((s) => s.user.id);
  const invalidate = useInvalidateWorkspace();

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const txQuery = useTransactionsQuery(activeWorkspaceId);
  const catQuery = useCategoriesQuery(activeWorkspaceId);

  const wallets = walletsQuery.data ?? [];
  const transactions = txQuery.data ?? [];
  const categories = catQuery.data ?? [];
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  const [previewRows, setPreviewRows] = useState<ImportedStatementRow[]>([]);
  const [selectedHashes, setSelectedHashes] = useState<Set<string>>(new Set());
  const [rawPasteText, setRawPasteText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const walletById = new Map(wallets.map((w) => [w.id, w.name]));
  const catById = new Map(categories.map((c) => [c.id, c.name]));

  const exportRows: ExportableLedgerRow[] = transactions.map((tx) => ({
    id: tx.id,
    occurredAt: tx.occurredAt,
    walletName: walletById.get(tx.walletId) ?? 'Wallet',
    categoryName: tx.categoryId ? (catById.get(tx.categoryId) ?? 'Uncategorized') : 'Uncategorized',
    type: tx.type as 'expense' | 'income' | 'transfer' | 'adjustment',
    amountMinor: tx.amountMinor,
    feeMinor: tx.feeMinor,
    currencyCode: tx.currencyCode,
    merchantName: tx.merchantName ?? '',
    note: tx.note ?? '',
    source: tx.source,
  }));

  function loadPreview(rows: ImportedStatementRow[]) {
    setPreviewRows(rows);
    const nonDuplicates = new Set<string>();
    for (const row of rows) {
      const exists = activeWorkspaceId
        ? mobileRepository.findTransactionByDedupeHash(activeWorkspaceId, row.dedupeHash)
        : null;
      if (!exists) {
        nonDuplicates.add(row.dedupeHash);
      }
    }
    setSelectedHashes(nonDuplicates);
    setStatusMessage(
      `Parsed ${rows.length} rows (${nonDuplicates.size} new, rest flagged duplicate).`,
    );
  }

  async function handlePickStatementFile() {
    setErrorMessage(null);
    setStatusMessage(null);
    const picked = await DocumentPicker.getDocumentAsync({
      type: [
        'text/csv',
        'text/comma-separated-values',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/pdf',
      ],
      copyToCacheDirectory: true,
    });
    const asset = picked.assets?.[0];
    if (picked.canceled || !asset?.uri) return;

    try {
      const file = new File(asset.uri);
      const lowerName = asset.name.toLowerCase();
      if (lowerName.endsWith('.xlsx')) {
        const bytes = await file.bytes();
        loadPreview(parseXlsxStatementBytes(bytes));
      } else if (lowerName.endsWith('.pdf')) {
        const bytes = await file.bytes();
        const extracted = extractTextFromPdfBytes(bytes);
        if (extracted.isEncrypted) {
          setErrorMessage(
            'This PDF is password-protected. Paste unlocked statement text lines below to import.',
          );
          return;
        }
        loadPreview(parseIndonesianBankPdfText(extracted.extractedText));
      } else {
        const text = await file.text();
        loadPreview(parseCsvStatementRows(text));
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to parse selected file.');
    }
  }

  function handleParsePastedText() {
    setErrorMessage(null);
    const pdfParsed = parseIndonesianBankPdfText(rawPasteText);
    const rows = pdfParsed.length > 0 ? pdfParsed : parseCsvStatementRows(rawPasteText);
    if (rows.length === 0) {
      setErrorMessage('Could not detect CSV or bank statement rows from pasted text.');
      return;
    }
    loadPreview(rows);
  }

  async function handleImportSelected() {
    if (!activeWorkspaceId || !wallets[0]) return;
    let importedCount = 0;
    for (const row of previewRows) {
      if (!selectedHashes.has(row.dedupeHash)) continue;
      mobileRepository.recordTransactionWithOutbox({
        workspaceId: activeWorkspaceId,
        walletId: wallets[0].id,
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
        createdBy: userId,
      });
      importedCount += 1;
    }
    setPreviewRows([]);
    setSelectedHashes(new Set());
    setStatusMessage(`Imported ${importedCount} rows cleanly.`);
    await invalidate(activeWorkspaceId);
  }

  async function handleExportFormat(format: 'csv' | 'xlsx' | 'pdf' | 'json') {
    setErrorMessage(null);
    const exportDir = new Directory(Paths.cache, 'kirafin-exports');
    exportDir.create({ intermediates: true, idempotent: true });

    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = `kirafin-statement-${stamp}.${format}`;
    const targetFile = new File(exportDir, fileName);

    if (format === 'csv') {
      targetFile.write(exportTransactionsToCsv(exportRows));
    } else if (format === 'json') {
      targetFile.write(
        JSON.stringify(
          {
            workspace: activeWs?.name ?? 'Kirafin',
            exportedAt: new Date().toISOString(),
            rows: exportRows,
          },
          null,
          2,
        ),
      );
    } else if (format === 'xlsx') {
      targetFile.write(exportTransactionsToXlsxBytes(exportRows));
    } else {
      const income = exportRows
        .filter((r) => r.type === 'income')
        .reduce((s, r) => s + r.amountMinor, 0);
      const expense = exportRows
        .filter((r) => r.type === 'expense')
        .reduce((s, r) => s + r.amountMinor, 0);
      targetFile.write(
        generateMonthlyReportPdfBytes({
          workspaceName: activeWs?.name ?? 'Kirafin',
          cycleLabel: stamp,
          totalIncomeMinor: income,
          totalExpenseMinor: expense,
          rows: exportRows,
        }),
      );
    }

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(targetFile.uri);
    }
    setStatusMessage(`Generated ${fileName} cleanly.`);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.container}
    >
      {errorMessage ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.expense },
          ]}
        >
          <Text style={[styles.bodyText, { color: tokens.expense }]}>{errorMessage}</Text>
        </View>
      ) : null}
      {statusMessage ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.income },
          ]}
        >
          <Text style={[styles.bodyText, { color: tokens.income }]}>{statusMessage}</Text>
        </View>
      ) : null}

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Import Bank Statements (CSV / Excel / Bank PDF)
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void handlePickStatementFile()}
          style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
        >
          <Text style={[styles.btnText, { color: tokens.onAccent }]}>Choose CSV, XLSX, or PDF</Text>
        </Pressable>

        <TextInput
          value={rawPasteText}
          onChangeText={setRawPasteText}
          multiline
          placeholder="Or paste statement lines (e.g. 01/12/2026 QRIS KOPI 28.000 DB)..."
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.textArea,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.borderControl,
              color: tokens.textPrimary,
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          onPress={handleParsePastedText}
          style={[
            styles.secondaryBtn,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
          ]}
        >
          <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
            Preview Pasted Statement
          </Text>
        </Pressable>
      </View>

      {previewRows.length > 0 ? (
        <View
          style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.accent }]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            Preview Rows ({selectedHashes.size} selected)
          </Text>
          {previewRows.map((row) => {
            const checked = selectedHashes.has(row.dedupeHash);
            return (
              <Pressable
                key={`${row.rowIndex}-${row.dedupeHash}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() => {
                  const next = new Set(selectedHashes);
                  if (next.has(row.dedupeHash)) next.delete(row.dedupeHash);
                  else next.add(row.dedupeHash);
                  setSelectedHashes(next);
                }}
                style={[styles.previewRow, { borderColor: tokens.borderSubtle }]}
              >
                <Text style={[styles.bodyText, { color: tokens.textPrimary, flex: 1 }]}>
                  [{checked ? 'x' : ' '}] {row.occurredAt.slice(0, 10)} | {row.description}
                </Text>
                <Text
                  style={[
                    styles.btnText,
                    { color: row.type === 'income' ? tokens.income : tokens.expense },
                  ]}
                >
                  {formatMoney(row.amountMinor, 'IDR')}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleImportSelected()}
            style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>Import Selected Rows</Text>
          </Pressable>
        </View>
      ) : null}

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Export Workspace Ledger ({exportRows.length} rows)
        </Text>
        <View style={styles.chipRow}>
          {(['csv', 'xlsx', 'pdf', 'json'] as const).map((fmt) => (
            <Pressable
              key={fmt}
              accessibilityRole="button"
              onPress={() => void handleExportFormat(fmt)}
              style={[
                styles.chip,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
              ]}
            >
              <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                Export {fmt.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  bodyText: {
    fontSize: 13,
    fontWeight: '600',
  },
  textArea: {
    minHeight: 84,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 12,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: 1,
    paddingVertical: 8,
    minHeight: TOUCH_TARGET_MIN_PX,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
