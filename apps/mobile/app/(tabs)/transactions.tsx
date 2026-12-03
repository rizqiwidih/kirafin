import { DEFAULT_BALANCE_MASK, formatMoney } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useCategoriesQuery,
  useInvalidateWorkspace,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePrivacyStore, useSessionStore } from '../../src/stores';

type FilterKind = 'all' | 'expense' | 'income' | 'transfer' | 'adjustment';

export default function TransactionsScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const invalidate = useInvalidateWorkspace();

  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const walletsQuery = useWalletsQuery(activeWorkspaceId);

  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);

  const transactions = transactionsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const wallets = walletsQuery.data ?? [];
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));

  const filtered = transactions.filter((tx) => {
    if (filterKind !== 'all' && tx.type !== filterKind) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const cat = tx.categoryId ? (categoryMap.get(tx.categoryId) ?? '') : '';
      const haystack = `${tx.merchantName ?? ''} ${tx.note ?? ''} ${cat}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  // Group transactions by local YYYY-MM-DD date.
  const groupsMap = new Map<string, typeof filtered>();
  for (const tx of filtered) {
    const dayKey = tx.occurredAt.slice(0, 10);
    const group = groupsMap.get(dayKey) ?? [];
    group.push(tx);
    groupsMap.set(dayKey, group);
  }
  const groupedDays = Array.from(groupsMap.entries());
  const selectedTx = transactions.find((t) => t.id === selectedTxId) ?? null;

  async function handleDelete(txId: string) {
    if (!activeWorkspaceId) return;
    mobileRepository.softDeleteTransactionWithOutbox({
      workspaceId: activeWorkspaceId,
      transactionId: txId,
    });
    setSelectedTxId(null);
    await invalidate(activeWorkspaceId);
  }

  async function handleDuplicate(tx: NonNullable<typeof selectedTx>) {
    if (!activeWorkspaceId) return;
    mobileRepository.recordTransactionWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId: tx.walletId,
      counterpartyWalletId: tx.counterpartyWalletId,
      categoryId: tx.categoryId,
      type: tx.type as 'expense' | 'income' | 'transfer' | 'adjustment',
      amountMinor: tx.amountMinor,
      feeMinor: tx.feeMinor,
      merchantName: tx.merchantName,
      note: tx.note,
      createdBy: userId,
    });
    setSelectedTxId(null);
    await invalidate(activeWorkspaceId);
  }

  return (
    <View style={[styles.container, { backgroundColor: tokens.bg }]}>
      <View
        style={[
          styles.controlsBox,
          { padding: spacing.md, borderBottomColor: tokens.borderSubtle },
        ]}
      >
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search merchant, note, or category"
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.searchInput,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderControl,
              color: tokens.textPrimary,
              borderRadius: radii.sm,
            },
          ]}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {(['all', 'expense', 'income', 'transfer', 'adjustment'] as const).map((kind) => {
            const active = filterKind === kind;
            return (
              <Pressable
                key={kind}
                accessibilityRole="button"
                onPress={() => setFilterKind(kind)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? tokens.accent : tokens.surface,
                    borderColor: active ? tokens.accent : tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? tokens.onAccent : tokens.textPrimary },
                  ]}
                >
                  {kind.charAt(0).toUpperCase() + kind.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={[styles.listContent, { padding: spacing.md }]}>
        {transactionsQuery.isLoading ? (
          <LoadingStateCard label="Loading transactions ledger" />
        ) : transactionsQuery.error ? (
          <ErrorStateCard
            title="Unable to load transactions"
            cause={
              transactionsQuery.error instanceof Error
                ? transactionsQuery.error.message
                : 'Local database query failed'
            }
            onRetry={() => void transactionsQuery.refetch()}
          />
        ) : groupedDays.length === 0 ? (
          transactions.length === 0 ? (
            <EmptyStateCard
              title="No transactions recorded yet"
              cause="Log your first transaction with the + button below."
              actionLabel={activeRole !== 'viewer' ? 'Add Transaction' : undefined}
              onAction={
                activeRole !== 'viewer' ? () => router.push('/quick-add/keypad') : undefined
              }
            />
          ) : (
            <EmptyStateCard
              title="No transactions match these filters"
              cause="Try clearing your search query or switching back to All."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearch('');
                setFilterKind('all');
              }}
            />
          )
        ) : (
          groupedDays.map(([day, items]) => (
            <View key={day} style={styles.dayGroup}>
              <Text style={[styles.dayHeader, { color: tokens.textSecondary }]}>{day}</Text>
              <View
                style={[
                  styles.groupCard,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderRadius: radii.md,
                  },
                ]}
              >
                {items.map((tx, idx) => {
                  const isIncome =
                    tx.type === 'income' ||
                    (tx.type === 'adjustment' && tx.adjustmentDirection !== 'out');
                  const sign = tx.type === 'transfer' ? '' : isIncome ? '+' : '-';
                  const amountColor =
                    tx.type === 'transfer'
                      ? tokens.textPrimary
                      : isIncome
                        ? tokens.income
                        : tokens.expense;
                  const catName = tx.categoryId
                    ? (categoryMap.get(tx.categoryId) ?? 'Category')
                    : tx.type;
                  return (
                    <Pressable
                      key={tx.id}
                      accessibilityRole="button"
                      onPress={() => setSelectedTxId(tx.id)}
                      style={[
                        styles.row,
                        idx > 0 ? { borderTopColor: tokens.borderSubtle, borderTopWidth: 1 } : null,
                      ]}
                    >
                      <View style={styles.rowText}>
                        <Text
                          style={[styles.rowTitle, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {tx.merchantName || tx.note || catName}
                        </Text>
                        <Text style={[styles.rowMeta, { color: tokens.textSecondary }]}>
                          {catName} · {walletMap.get(tx.walletId) ?? 'Wallet'}
                        </Text>
                      </View>
                      <Text style={[styles.rowAmount, { color: amountColor }]}>
                        {isBalanceVisible
                          ? `${sign}${formatMoney(tx.amountMinor, tx.currencyCode)}`
                          : DEFAULT_BALANCE_MASK}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <Modal
        visible={Boolean(selectedTx)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedTxId(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.borderControl,
                borderRadius: radii.lg,
                padding: spacing.lg,
              },
            ]}
          >
            {selectedTx ? (
              <>
                <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
                  {selectedTx.merchantName || selectedTx.type}
                </Text>
                <Text style={[styles.rowMeta, { color: tokens.textSecondary }]}>
                  {formatMoney(selectedTx.amountMinor, selectedTx.currencyCode)} ·{' '}
                  {selectedTx.occurredAt.slice(0, 10)}
                </Text>
                {selectedTx.note ? (
                  <Text style={[styles.rowMeta, { color: tokens.textPrimary }]}>
                    {selectedTx.note}
                  </Text>
                ) : null}

                {activeRole !== 'viewer' ? (
                  <View style={styles.modalActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void handleDuplicate(selectedTx)}
                      style={[
                        styles.actionBtn,
                        {
                          backgroundColor: tokens.surface,
                          borderColor: tokens.borderControl,
                          borderWidth: 1,
                          borderRadius: radii.sm,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: tokens.textPrimary }]}>
                        Duplicate
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void handleDelete(selectedTx.id)}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: tokens.expense, borderRadius: radii.sm },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: tokens.onAccent }]}>Delete</Text>
                    </Pressable>
                  </View>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSelectedTxId(null)}
                  style={[
                    styles.closeBtn,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderControl,
                      borderWidth: 1,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: tokens.textPrimary }]}>Close</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  controlsBox: { gap: 10, borderBottomWidth: 1 },
  searchInput: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  chipsRow: { gap: TOUCH_TARGET_GAP_MIN_PX },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  listContent: { gap: spacing.md, paddingBottom: 40 },
  dayGroup: { gap: 6 },
  dayHeader: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  groupCard: { borderWidth: 1, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    gap: 12,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowMeta: { fontSize: 12 },
  rowAmount: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalCard: { borderWidth: 1, gap: 12 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalActions: { flexDirection: 'row', gap: TOUCH_TARGET_GAP_MIN_PX, marginTop: 8 },
  actionBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
