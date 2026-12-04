import {
  formatDateHeaderLabel,
  formatDateTimeLabel,
  formatMoney,
  formatTimeLabel,
  getLocalDateParts,
  getUiCopy,
  translateCategoryLabel,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Copy,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { DuplicateSuggestions } from '../../src/components/DuplicateSuggestions';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { FilterSheet } from '../../src/components/v2/FilterSheet';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useCategoriesQuery,
  useInvalidateWorkspace,
  usePendingDraftsQuery,
  usePendingRawDraftsQuery,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';
import { canUseLedger } from '../../src/workspace/permissions';

type FilterKind = 'all' | 'expense' | 'income' | 'transfer' | 'adjustment';

const FILTER_LABELS: Record<FilterKind, { readonly id: string; readonly en: string }> = {
  all: { id: 'Semua', en: 'All' },
  expense: { id: 'Keluar', en: 'Expense' },
  income: { id: 'Masuk', en: 'Income' },
  transfer: { id: 'Transfer', en: 'Transfer' },
  adjustment: { id: 'Penyesuaian', en: 'Adjustment' },
};

export default function TransactionsScreen() {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const copy = getUiCopy(locale);

  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const pendingDraftsQuery = usePendingDraftsQuery(activeWorkspaceId);
  const pendingRawQuery = usePendingRawDraftsQuery(activeWorkspaceId);

  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [walletFilter, setWalletFilter] = useState('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);

  const transactions = transactionsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const wallets = walletsQuery.data ?? [];
  const pendingDrafts = pendingDraftsQuery.data ?? [];
  const pendingRawDrafts = pendingRawQuery.data ?? [];
  const pendingNotificationCount = pendingDrafts.length + pendingRawDrafts.length;

  const prevWorkspaceIdRef = useRef(activeWorkspaceId);
  useEffect(() => {
    if (prevWorkspaceIdRef.current !== activeWorkspaceId) {
      prevWorkspaceIdRef.current = activeWorkspaceId;
      setWalletFilter('all');
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (walletFilter !== 'all' && !wallets.some((wallet) => wallet.id === walletFilter)) {
      setWalletFilter('all');
    }
  }, [walletFilter, wallets]);
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));

  const filtered = transactions.filter((tx) => {
    if (filterKind !== 'all' && tx.type !== filterKind) return false;
    if (walletFilter !== 'all' && tx.walletId !== walletFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const cat = tx.categoryId ? (categoryMap.get(tx.categoryId) ?? '') : '';
      const haystack = `${tx.merchantName ?? ''} ${tx.note ?? ''} ${cat}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const groupsMap = new Map<string, typeof filtered>();
  for (const tx of filtered) {
    const dayKey = getLocalDateParts(tx.occurredAt).isoDate;
    const group = groupsMap.get(dayKey) ?? [];
    group.push(tx);
    groupsMap.set(dayKey, group);
  }
  const groupedDays = Array.from(groupsMap.entries());
  const selectedTx = transactions.find((t) => t.id === selectedTxId) ?? null;

  async function handleDelete(txId: string) {
    if (!activeWorkspaceId) return;
    void triggerHaptic('warning');
    mobileRepository.softDeleteTransactionWithOutbox({
      workspaceId: activeWorkspaceId,
      transactionId: txId,
    });
    setSelectedTxId(null);
    await invalidate(activeWorkspaceId);
  }

  async function handleDuplicate(tx: NonNullable<typeof selectedTx>) {
    if (!activeWorkspaceId) return;
    void triggerHaptic('success');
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
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: tokens.bg }]}>
      <View
        style={[
          styles.controlsBox,
          { padding: spacing.md, borderBottomColor: tokens.borderSubtle },
        ]}
      >
        <Text
          style={{
            fontFamily: 'Sora_700Bold',
            fontSize: 22,
            letterSpacing: -0.4,
            color: tokens.textPrimary,
            marginBottom: 4,
          }}
        >
          {copy.home.recentTransactions}
        </Text>
        <View style={styles.kindRow}>
          {(['all', 'expense', 'income', 'transfer'] as const).map((kind) => {
            const active = filterKind === kind;
            return (
              <Pressable
                key={kind}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilterKind(kind)}
                style={[
                  styles.kindChip,
                  {
                    backgroundColor: active ? tokens.accent : tokens.surface,
                    borderColor: active ? tokens.accent : tokens.borderSubtle,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.kindChipText,
                    { color: active ? tokens.onAccent : tokens.textSecondary },
                  ]}
                >
                  {FILTER_LABELS[kind][locale]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View
          style={[
            styles.searchWrap,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.full,
            },
          ]}
        >
          <Search size={16} color={tokens.textMuted} strokeWidth={2} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={
              locale === 'id'
                ? 'Cari merchant, catatan, atau kategori'
                : 'Search merchant, note, or category'
            }
            placeholderTextColor={tokens.textMuted}
            style={[styles.searchInput, { color: tokens.textPrimary }]}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void triggerHaptic('light');
            setFilterOpen(true);
          }}
          style={[
            styles.filterButton,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.control,
            },
          ]}
        >
          <SlidersHorizontal size={16} color={tokens.textPrimary} strokeWidth={1.8} />
          <Text style={[styles.filterText, { color: tokens.textPrimary }]}>
            {locale === 'id' ? 'Filter' : 'Filters'}
          </Text>
          {filterKind !== 'all' || walletFilter !== 'all' ? (
            <View style={[styles.filterDot, { backgroundColor: tokens.accent }]} />
          ) : null}
        </Pressable>

        <FilterSheet
          visible={filterOpen}
          onClose={() => setFilterOpen(false)}
          kinds={(['all', 'expense', 'income', 'transfer', 'adjustment'] as const).map((kind) => ({
            value: kind,
            label: FILTER_LABELS[kind][locale],
          }))}
          kind={filterKind}
          onKind={(value) => setFilterKind(value as FilterKind)}
          wallets={[
            { value: 'all', label: locale === 'id' ? 'Semua dompet' : 'All wallets' },
            ...wallets
              .filter((wallet) => !wallet.deletedAt)
              .map((wallet) => ({
                value: wallet.id,
                label: wallet.name,
              })),
          ]}
          walletId={walletFilter}
          onWallet={setWalletFilter}
          onReset={() => {
            setFilterKind('all');
            setWalletFilter('all');
          }}
        />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.listContent,
          { padding: spacing.md, paddingBottom: Math.max(108, insets.bottom + 94) },
        ]}
      >
        {pendingNotificationCount > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void triggerHaptic('light');
              router.push('/notifications/queue');
            }}
            style={[
              styles.notificationBanner,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.accent,
                borderRadius: radii.card,
              },
            ]}
          >
            <View style={styles.notificationBannerText}>
              <Text style={[styles.notificationBannerTitle, { color: tokens.textPrimary }]}>
                {pendingNotificationCount}{' '}
                {locale === 'id'
                  ? 'transaksi dari notifikasi menunggu'
                  : 'notification transactions pending'}
              </Text>
              <Text style={[styles.notificationBannerMeta, { color: tokens.textSecondary }]}>
                {pendingDrafts[0]?.parsedMerchant ??
                  pendingRawDrafts[0]?.title ??
                  (locale === 'id' ? 'Tinjau draft' : 'Review drafts')}
              </Text>
            </View>
            <Text style={[styles.notificationBannerCta, { color: tokens.accentText }]}>
              {locale === 'id' ? 'Tinjau' : 'Review'}
            </Text>
          </Pressable>
        ) : null}

        {activeWorkspaceId ? (
          <DuplicateSuggestions
            workspaceId={activeWorkspaceId}
            transactions={transactions}
            onDismissed={() => void invalidate(activeWorkspaceId)}
          />
        ) : null}
        {transactionsQuery.isLoading ? (
          <LoadingStateCard label={copy.common.loadingData} />
        ) : transactionsQuery.error ? (
          <ErrorStateCard
            title={
              locale === 'id' ? 'Gagal memuat riwayat transaksi' : 'Failed to load transactions'
            }
            cause={
              transactionsQuery.error instanceof Error
                ? transactionsQuery.error.message
                : locale === 'id'
                  ? 'Kesalahan database lokal'
                  : 'Local database error'
            }
            retryLabel={copy.common.retry}
            onRetry={() => void transactionsQuery.refetch()}
          />
        ) : groupedDays.length === 0 ? (
          transactions.length === 0 ? (
            <EmptyStateCard
              title={locale === 'id' ? 'Belum ada transaksi' : 'No transactions yet'}
              cause={
                locale === 'id'
                  ? 'Catat pengeluaran atau pemasukan pertama Anda dengan tombol + di bawah.'
                  : 'Record your first expense or income using the + button below.'
              }
              actionLabel={locale === 'id' ? 'Catat Transaksi' : 'Log Transaction'}
              onAction={() => router.push('/quick-add/keypad')}
            />
          ) : (
            <EmptyStateCard
              title={
                locale === 'id' ? 'Tidak ada transaksi yang cocok' : 'No matching transactions'
              }
              cause={
                locale === 'id'
                  ? 'Coba hapus kata kunci pencarian atau pilih filter Semua.'
                  : 'Clear the search keyword or switch filter back to All.'
              }
              actionLabel={locale === 'id' ? 'Reset Filter' : 'Reset Filter'}
              onAction={() => {
                setSearch('');
                setFilterKind('all');
              }}
            />
          )
        ) : (
          groupedDays.map(([day, items]) => (
            <View key={day} style={styles.dayGroup}>
              <Text style={[styles.dayHeader, { color: tokens.textSecondary }]}>
                {formatDateHeaderLabel(day, locale)}
              </Text>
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
                  const isTransfer = tx.type === 'transfer';
                  const sign = isTransfer ? '' : isIncome ? '+' : '-';
                  const amountColor = isTransfer
                    ? tokens.textPrimary
                    : isIncome
                      ? tokens.income
                      : tokens.expense;
                  const rawCatName = tx.categoryId
                    ? (categoryMap.get(tx.categoryId) ??
                      (locale === 'id' ? 'Kategori' : 'Category'))
                    : tx.type;
                  const catName = translateCategoryLabel(rawCatName, locale);
                  const TxIcon = isTransfer
                    ? ArrowLeftRight
                    : isIncome
                      ? ArrowDownLeft
                      : ArrowUpRight;

                  return (
                    <Pressable
                      key={tx.id}
                      accessibilityRole="button"
                      onPress={() => {
                        void triggerHaptic('light');
                        setSelectedTxId(tx.id);
                      }}
                      style={[
                        styles.row,
                        idx > 0 ? { borderTopColor: tokens.borderSubtle, borderTopWidth: 1 } : null,
                      ]}
                    >
                      <View
                        style={[
                          styles.txIconCircle,
                          { backgroundColor: tokens.surfaceElevated, borderRadius: radii.full },
                        ]}
                      >
                        <TxIcon size={15} color={amountColor} strokeWidth={2} />
                      </View>
                      <View style={styles.rowText}>
                        <Text
                          style={[styles.rowTitle, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {tx.merchantName || tx.note || catName}
                        </Text>
                        <Text style={[styles.rowMeta, { color: tokens.textSecondary }]}>
                          {catName} ·{' '}
                          {walletMap.get(tx.walletId) ?? (locale === 'id' ? 'Dompet' : 'Wallet')} ·{' '}
                          {formatTimeLabel(tx.occurredAt)}
                        </Text>
                      </View>
                      <Text style={[styles.rowAmount, { color: amountColor }]}>
                        {`${sign}${formatMoney(tx.amountMinor, tx.currencyCode)}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <WhiteBottomSheet
        visible={Boolean(selectedTx)}
        onClose={() => setSelectedTxId(null)}
        title={
          selectedTx?.merchantName ||
          selectedTx?.note ||
          (locale === 'id' ? 'Detail Transaksi' : 'Transaction Details')
        }
        subtitle={
          selectedTx
            ? `${formatDateTimeLabel(selectedTx.occurredAt, locale)} · ${walletMap.get(selectedTx.walletId) ?? (locale === 'id' ? 'Dompet' : 'Wallet')}`
            : ''
        }
        snapPoints={['44%', '62%']}
        scrollable={false}
      >
        {selectedTx ? (
          <View style={{ gap: spacing.md }}>
            <View
              style={[
                styles.sheetDetailCard,
                {
                  backgroundColor: tokens.sheetSurface,
                  borderRadius: radii.md,
                  padding: spacing.md,
                },
              ]}
            >
              <Text style={[styles.sheetLabel, { color: tokens.sheetTextSecondary }]}>
                {locale === 'id' ? 'Nominal' : 'Amount'}
              </Text>
              <Text style={[styles.sheetAmount, { color: tokens.sheetTextPrimary }]}>
                {formatMoney(selectedTx.amountMinor, selectedTx.currencyCode)}
              </Text>
            </View>

            {canUseLedger(activeRole) ? (
              <View style={styles.modalRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleDuplicate(selectedTx)}
                  style={[
                    styles.modalBtn,
                    { backgroundColor: tokens.accent, borderRadius: radii.full },
                  ]}
                >
                  <Copy size={15} color={tokens.onAccent} strokeWidth={2} />
                  <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                    {locale === 'id' ? 'Duplikat' : 'Duplicate'}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleDelete(selectedTx.id)}
                  style={[
                    styles.modalBtn,
                    {
                      backgroundColor: '#FEF2F2',
                      borderColor: '#FCA5A5',
                      borderWidth: 1,
                      borderRadius: radii.full,
                    },
                  ]}
                >
                  <Trash2 size={15} color="#B91C1C" strokeWidth={2} />
                  <Text style={[styles.btnText, { color: '#B91C1C' }]}>
                    {locale === 'id' ? 'Hapus' : 'Delete'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}
      </WhiteBottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  controlsBox: { gap: spacing.sm, borderBottomWidth: 1 },
  kindRow: { flexDirection: 'row', gap: 6 },
  kindChip: { minHeight: 36, paddingHorizontal: 12, borderWidth: 1, justifyContent: 'center' },
  kindChipText: { fontFamily: 'Sora_600SemiBold', fontSize: 12 },
  notificationBanner: {
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  notificationBannerText: { flex: 1, gap: 2 },
  notificationBannerTitle: { fontFamily: 'Sora_600SemiBold', fontSize: 13 },
  notificationBannerMeta: { fontFamily: 'Sora_400Regular', fontSize: 12 },
  notificationBannerCta: { fontFamily: 'Sora_700Bold', fontSize: 12 },
  searchWrap: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Sora_400Regular',
    fontSize: 14,
  },
  filterButton: {
    minHeight: 44,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterText: { fontSize: 13, fontWeight: '600' },
  filterDot: { width: 6, height: 6, borderRadius: 3 },
  chipsRow: { gap: TOUCH_TARGET_GAP_MIN_PX },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX - 4,
    paddingHorizontal: 14,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipText: { fontFamily: 'Sora_600SemiBold', fontSize: 13, fontWeight: '600' },
  listContent: { gap: spacing.md, paddingBottom: 96 },
  dayGroup: { gap: 6 },
  dayHeader: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  groupCard: { borderWidth: 1, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    minHeight: 60,
    gap: 12,
  },
  txIconCircle: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: 'Sora_600SemiBold', fontSize: 14, fontWeight: '600' },
  rowMeta: { fontFamily: 'Sora_400Regular', fontSize: 12 },
  rowAmount: {
    fontFamily: 'Sora_700Bold',
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sheetDetailCard: { gap: 4 },
  sheetLabel: { fontFamily: 'Sora_500Medium', fontSize: 12 },
  sheetAmount: {
    fontFamily: 'Sora_700Bold',
    fontSize: 24,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  modalRow: { flexDirection: 'row', gap: TOUCH_TARGET_GAP_MIN_PX },
  modalBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX + 2,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  btnText: { fontFamily: 'Sora_700Bold', fontSize: 14, fontWeight: '700' },
});
