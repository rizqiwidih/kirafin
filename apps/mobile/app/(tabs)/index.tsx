import {
  calculateDailySafeToSpend,
  computeRecordedTotalBalanceMinor,
  DEFAULT_BALANCE_MASK,
  formatMoney,
  getPaydayCycleBounds,
  getUiCopy,
  matchInternalTransfers,
  type TxType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  Eye,
  EyeOff,
  MessageSquare,
  Mic,
  Plus,
  ScanLine,
  Target,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NestedCurrencyText } from '../../src/components/NestedCurrencyText';
import { ReminderOptInModal } from '../../src/components/ReminderOptInModal';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useBillsQuery,
  useBudgetsQuery,
  useCategoriesQuery,
  useInvalidateWorkspace,
  useMarketRatesQuery,
  useMergeTransferMutation,
  usePendingDraftsQuery,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import {
  getReminderNotificationPermissionGranted,
  requestReminderNotificationPermission,
  syncScheduledReminders,
} from '../../src/services/reminderScheduler';
import {
  useCaptureStore,
  usePreferencesStore,
  usePrivacyStore,
  useSessionStore,
} from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';
import { pushWidgetSnapshotUpdate } from '../../src/widget/widgetTaskHandler';

export default function HomeScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const workspaces = useSessionStore((s) => s.workspaces);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const toggleBalanceVisibility = usePrivacyStore((s) => s.toggleBalanceVisibility);
  const fxTickerEnabled = usePreferencesStore((s) => s.fxTickerEnabled);
  const reminderPromptDismissed = usePreferencesStore((s) => s.reminderPromptDismissed);
  const setReminderPromptDismissed = usePreferencesStore((s) => s.setReminderPromptDismissed);
  const resolvedLocale = usePreferencesStore((s) => s.resolvedLocale);
  const tonePersona = usePreferencesStore((s) => s.tonePersona);
  const remindRecurringBillsH1 = usePreferencesStore((s) => s.remindRecurringBillsH1);
  const remindBudget80Pct = usePreferencesStore((s) => s.remindBudget80Pct);
  const remindCreditDueH3 = usePreferencesStore((s) => s.remindCreditDueH3);
  const showAmountInReminderNotif = usePreferencesStore((s) => s.showAmountInReminderNotif);
  const [showReminderOptIn, setShowReminderOptIn] = useState(false);
  const lastAutoSaved = useCaptureStore((s) => s.lastAutoSaved);
  const setLastAutoSaved = useCaptureStore((s) => s.setLastAutoSaved);
  const invalidate = useInvalidateWorkspace();

  const copy = getUiCopy(resolvedLocale);
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const currencyCode = activeWs?.baseCurrency ?? 'IDR';
  const cycleBounds = getPaydayCycleBounds({
    referenceIsoUtc: new Date().toISOString(),
    paydayDay: activeWs?.paydayDay ?? 1,
  });

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const budgetsQuery = useBudgetsQuery(activeWorkspaceId, cycleBounds.cycleKey);
  const billsQuery = useBillsQuery(activeWorkspaceId);
  const pendingDraftsQuery = usePendingDraftsQuery(activeWorkspaceId);
  const ratesQuery = useMarketRatesQuery();
  const mergeTransfer = useMergeTransferMutation(activeWorkspaceId);

  const isLoading = walletsQuery.isLoading || transactionsQuery.isLoading;
  const errorObj = walletsQuery.error ?? transactionsQuery.error;

  const wallets = walletsQuery.data ?? [];
  const transactions = transactionsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const budgets = budgetsQuery.data ?? [];
  const bills = billsQuery.data ?? [];
  const pendingDrafts = pendingDraftsQuery.data ?? [];
  const fxTickerPairs = Object.entries(ratesQuery.data ?? {})
    .filter(([sym]) => sym.startsWith('FX:'))
    .slice(0, 6);

  const totalLiquidMinor = computeRecordedTotalBalanceMinor(wallets);

  const cycleSpentMinor = transactions
    .filter(
      (tx) =>
        tx.type === 'expense' &&
        tx.occurredAt.slice(0, 10) >= cycleBounds.startDate &&
        tx.occurredAt.slice(0, 10) <= cycleBounds.endDate,
    )
    .reduce((sum, tx) => sum + tx.baseAmountMinor, 0);

  const totalCycleBudgetMinor = budgets.reduce((sum, b) => sum + b.limitMinor, 0);
  const effectiveBudgetMinor =
    totalCycleBudgetMinor > 0 ? totalCycleBudgetMinor : Math.max(0, totalLiquidMinor);

  const safeToSpend = calculateDailySafeToSpend({
    cycleBudgetMinor: effectiveBudgetMinor,
    cycleSpentMinor,
    upcomingUnpaidBillsMinor: 0,
    daysRemaining: cycleBounds.daysRemaining,
  });

  const spendRatio =
    effectiveBudgetMinor > 0 ? Math.min(1, cycleSpentMinor / effectiveBudgetMinor) : 0;

  const transferMatches = matchInternalTransfers(
    transactions.map((t) => ({
      id: t.id,
      workspaceId: t.workspaceId,
      walletId: t.walletId,
      type: t.type as TxType,
      baseAmountMinor: t.baseAmountMinor,
      occurredAt: t.occurredAt,
      transferGroupId: t.transferGroupId,
      deletedAt: t.deletedAt,
    })),
  );
  const topTransferMatch = transferMatches[0];

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));
  const walletNameById = new Map(wallets.map((w) => [w.id, w.name]));
  const recentFive = transactions.slice(0, 5);

  useEffect(() => {
    void pushWidgetSnapshotUpdate({
      workspaceName: activeWs?.name ?? 'Kirafin',
      safeToSpendMinor: safeToSpend.dailySafeMinor,
      currencyCode,
      daysRemaining: cycleBounds.daysRemaining,
      isVisible: isBalanceVisible,
      updatedAt: new Date().toISOString(),
    });
  }, [
    activeWs?.name,
    currencyCode,
    cycleBounds.daysRemaining,
    isBalanceVisible,
    safeToSpend.dailySafeMinor,
  ]);

  useEffect(() => {
    if (reminderPromptDismissed) return;
    const hasEligibleObligation =
      bills.length > 0 ||
      budgets.length > 0 ||
      wallets.some((w) => w.type === 'credit_card' || w.type === 'paylater');
    if (!hasEligibleObligation) return;
    void getReminderNotificationPermissionGranted().then((granted) => {
      if (!granted) {
        setShowReminderOptIn(true);
      }
    });
  }, [bills.length, budgets.length, reminderPromptDismissed, wallets]);

  async function handleAllowReminders() {
    setShowReminderOptIn(false);
    setReminderPromptDismissed(true);
    const granted = await requestReminderNotificationPermission();
    if (!granted) return;
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    await syncScheduledReminders({
      referenceIsoUtc: new Date().toISOString(),
      cycleKey: cycleBounds.cycleKey,
      cycleStartDate: cycleBounds.startDate,
      cycleEndDate: cycleBounds.endDate,
      locale: resolvedLocale,
      tonePersona,
      remindRecurringBillsH1,
      remindBudget80Pct,
      remindCreditDueH3,
      showAmountInReminderNotif,
      bills: bills.map((b) => ({
        id: b.id,
        name: b.name,
        amountMinor: b.amountMinor,
        nextDueDate: b.nextDueDate,
        isActive: Boolean(b.isActive),
      })),
      wallets: wallets.map((w) => ({
        id: w.id,
        name: w.name,
        type: w.type as
          | 'cash'
          | 'bank'
          | 'e_wallet'
          | 'credit_card'
          | 'paylater'
          | 'e_money'
          | 'investment',
        currencyCode: w.currencyCode,
        cachedBalanceMinor: w.cachedBalanceMinor,
        dueDay: w.dueDay,
        isArchived: Boolean(w.isArchived),
        deletedAt: w.deletedAt,
      })),
      budgets: budgets.map((b) => ({
        id: b.id,
        categoryId: b.categoryId,
        categoryName: b.categoryId ? (catMap.get(b.categoryId) ?? 'Category') : 'All Expenses',
        limitMinor: b.limitMinor,
        alertThresholdPct: b.alertThresholdPct,
      })),
      transactions: transactions.map((t) => ({
        type: t.type,
        categoryId: t.categoryId,
        baseAmountMinor: t.baseAmountMinor,
        occurredAt: t.occurredAt,
        deletedAt: t.deletedAt,
      })),
    });
  }

  const quickActions = [
    {
      key: 'log',
      label: copy.home.quickLog,
      icon: Plus,
      primary: true,
      onPress: () => router.push('/quick-add/keypad'),
    },
    {
      key: 'voice',
      label: copy.home.quickVoice,
      icon: Mic,
      primary: false,
      onPress: () => router.push('/quick-add/voice'),
    },
    {
      key: 'scan',
      label: copy.home.quickScan,
      icon: ScanLine,
      primary: false,
      onPress: () => router.push('/quick-add/scan'),
    },
    {
      key: 'kira',
      label: copy.home.quickKira,
      icon: MessageSquare,
      primary: false,
      onPress: () => router.push('/ai/chat'),
    },
  ] as const;

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      {fxTickerEnabled && fxTickerPairs.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.tickerStrip}>
            {fxTickerPairs.map(([sym, rate]) => (
              <View
                key={sym}
                style={[
                  styles.tickerChip,
                  { backgroundColor: tokens.surface, borderRadius: radii.full },
                ]}
              >
                <Text style={[styles.tickerItem, { color: tokens.textSecondary }]}>
                  {sym.replace('FX:', '').replace('_', '/')} {formatMoney(Math.round(rate), 'IDR')}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}

      <View
        style={[
          styles.heroCard,
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderRadius: radii.card,
            padding: spacing.lg,
          },
        ]}
      >
        <View style={styles.heroTopRow}>
          <View style={styles.balanceCol}>
            <Text style={[styles.heroLabel, { color: tokens.textSecondary }]}>
              {copy.home.recordedBalance}
            </Text>
            <NestedCurrencyText
              amountMinor={totalLiquidMinor}
              currencyCode={currencyCode}
              visible={isBalanceVisible}
              primarySize={34}
              prefixSize={18}
              tailSize={20}
            />
            {activeRole !== 'child' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void triggerHaptic('light');
                  router.push('/(tabs)/wallets');
                }}
                style={styles.breakdownRow}
              >
                <Text style={[styles.breakdownLink, { color: tokens.accentText }]}>
                  {copy.home.balanceBreakdown}
                </Text>
                <ChevronRight size={14} color={tokens.accentText} strokeWidth={2.2} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ checked: isBalanceVisible }}
            accessibilityLabel={isBalanceVisible ? 'Sembunyikan saldo' : 'Tampilkan saldo'}
            onPress={() => {
              void triggerHaptic('light');
              toggleBalanceVisibility();
            }}
            style={({ pressed }) => [
              styles.eyeButton,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.full,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            {isBalanceVisible ? (
              <EyeOff size={18} color={tokens.textPrimary} strokeWidth={1.85} />
            ) : (
              <Eye size={18} color={tokens.textPrimary} strokeWidth={1.85} />
            )}
          </Pressable>
        </View>

        <View style={[styles.safeBox, { borderTopColor: tokens.borderSubtle }]}>
          <View style={styles.safeHeaderRow}>
            <Text style={[styles.heroLabel, { color: tokens.textSecondary }]}>
              {copy.home.dailySafeToSpend}
            </Text>
            <Text style={[styles.daysCaption, { color: tokens.textMuted }]}>
              {cycleBounds.daysRemaining} {copy.home.daysLeft}
            </Text>
          </View>
          <NestedCurrencyText
            amountMinor={safeToSpend.dailySafeMinor}
            currencyCode={currencyCode}
            visible={isBalanceVisible}
            primarySize={22}
            prefixSize={14}
            tailSize={15}
            primaryColor={tokens.accentText}
          />
          <View
            style={[
              styles.progressTrack,
              { backgroundColor: tokens.surfaceElevated, borderRadius: radii.full },
            ]}
          >
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.round(spendRatio * 100)}%`,
                  backgroundColor: spendRatio >= 0.8 ? tokens.warning : tokens.accent,
                  borderRadius: radii.full,
                },
              ]}
            />
          </View>
        </View>

        {activeRole !== 'viewer' ? (
          <View style={styles.quickActionsRow}>
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <Pressable
                  key={act.key}
                  accessibilityRole="button"
                  onPress={() => {
                    void triggerHaptic('light');
                    act.onPress();
                  }}
                  style={({ pressed }) => [
                    styles.quickActionPill,
                    {
                      backgroundColor: act.primary ? tokens.accent : tokens.surfaceElevated,
                      borderRadius: radii.full,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Icon
                    size={16}
                    color={act.primary ? tokens.onAccent : tokens.textPrimary}
                    strokeWidth={2}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.quickActionText,
                      { color: act.primary ? tokens.onAccent : tokens.textPrimary },
                    ]}
                  >
                    {act.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>

      <View style={styles.shortcutRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void triggerHaptic('light');
            router.push('/reports');
          }}
          style={({ pressed }) => [
            styles.shortcutCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.md,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <BarChart3 size={18} color={tokens.accentText} strokeWidth={2} />
          <Text style={[styles.shortcutText, { color: tokens.textPrimary }]}>
            {copy.home.reportsShortcut}
          </Text>
          <ChevronRight size={15} color={tokens.textMuted} strokeWidth={2} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void triggerHaptic('light');
            router.push('/planning');
          }}
          style={({ pressed }) => [
            styles.shortcutCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.md,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Target size={18} color={tokens.accentText} strokeWidth={2} />
          <Text style={[styles.shortcutText, { color: tokens.textPrimary }]}>
            {copy.home.planningShortcut}
          </Text>
          <ChevronRight size={15} color={tokens.textMuted} strokeWidth={2} />
        </Pressable>
      </View>

      {lastAutoSaved && activeWorkspaceId ? (
        <View
          style={[
            styles.bannerCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.accent,
              borderRadius: radii.md,
            },
          ]}
        >
          <Text style={[styles.bannerTitle, { color: tokens.textPrimary }]}>
            Tercatat otomatis dari notifikasi
          </Text>
          <Text style={[styles.bannerSubtitle, { color: tokens.textSecondary }]}>
            {lastAutoSaved.summary}
          </Text>
          <View style={styles.bannerActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void triggerHaptic('warning');
                mobileRepository.undoAutoSavedTransaction(
                  activeWorkspaceId,
                  lastAutoSaved.transactionId,
                );
                setLastAutoSaved(null);
                void invalidate(activeWorkspaceId);
              }}
              style={[
                styles.bannerPillBtn,
                { backgroundColor: tokens.expense, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.bannerBtnText, { color: '#111111' }]}>Batalkan</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setLastAutoSaved(null)}
              style={[
                styles.bannerPillBtn,
                { backgroundColor: tokens.surfaceElevated, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.bannerBtnText, { color: tokens.textPrimary }]}>Simpan</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {pendingDrafts.length > 0 ? (
        <View
          style={[
            styles.bannerCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.warning,
              borderRadius: radii.md,
            },
          ]}
        >
          <Text style={[styles.bannerTitle, { color: tokens.textPrimary }]}>
            Draft Notifikasi ({pendingDrafts.length})
          </Text>
          <Text style={[styles.bannerSubtitle, { color: tokens.textSecondary }]}>
            {pendingDrafts[0]?.parsedMerchant ?? 'Transaksi Bank'}:{' '}
            {formatMoney(pendingDrafts[0]?.parsedAmountMinor ?? 0, 'IDR')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/notifications/queue')}
            style={[
              styles.bannerPillBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.full },
            ]}
          >
            <Text style={[styles.bannerBtnText, { color: tokens.onAccent }]}>Tinjau Draft</Text>
          </Pressable>
        </View>
      ) : null}

      {topTransferMatch ? (
        <View
          style={[
            styles.bannerCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderControl,
              borderRadius: radii.md,
            },
          ]}
        >
          <Text style={[styles.bannerTitle, { color: tokens.textPrimary }]}>
            Terdeteksi transfer antar dompet
          </Text>
          <Text style={[styles.bannerSubtitle, { color: tokens.textSecondary }]}>
            Gabungkan {formatMoney(topTransferMatch.transferAmountMinor, currencyCode)} dari{' '}
            {walletNameById.get(topTransferMatch.sourceWalletId) ?? 'Dompet'} ke{' '}
            {walletNameById.get(topTransferMatch.targetWalletId) ?? 'Dompet'}?
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void triggerHaptic('success');
              mergeTransfer.mutate(topTransferMatch);
            }}
            style={[
              styles.bannerPillBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.full },
            ]}
          >
            <Text style={[styles.bannerBtnText, { color: tokens.onAccent }]}>Gabung Transfer</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          {copy.home.recentTransactions}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void triggerHaptic('light');
            router.push('/(tabs)/transactions');
          }}
          style={styles.linkBtn}
        >
          <Text style={[styles.linkText, { color: tokens.accentText }]}>{copy.home.viewAll}</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <LoadingStateCard label={copy.common.loadingData} />
      ) : errorObj ? (
        <ErrorStateCard
          title="Gagal memuat data lokal"
          cause={errorObj instanceof Error ? errorObj.message : 'Kesalahan database lokal'}
          retryLabel={copy.common.retry}
          onRetry={() => {
            void walletsQuery.refetch();
            void transactionsQuery.refetch();
          }}
        />
      ) : recentFive.length === 0 ? (
        <EmptyStateCard
          title="Belum ada transaksi di siklus ini"
          cause="Ketuk tombol + di bawah untuk mencatat pemasukan atau pengeluaran pertama Anda."
          actionLabel={activeRole !== 'viewer' ? 'Catat Transaksi' : undefined}
          onAction={activeRole !== 'viewer' ? () => router.push('/quick-add/keypad') : undefined}
        />
      ) : (
        <View
          style={[
            styles.listCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.md,
            },
          ]}
        >
          {recentFive.map((tx, idx) => {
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
            const catLabel = tx.categoryId
              ? (categoryNameById.get(tx.categoryId) ?? 'Kategori')
              : tx.isSplitParent
                ? 'Split Kategori'
                : tx.type === 'transfer'
                  ? 'Transfer'
                  : 'Penyesuaian';
            const walletLabel = walletNameById.get(tx.walletId) ?? 'Dompet';
            const TxIcon = isTransfer ? ArrowLeftRight : isIncome ? ArrowDownLeft : ArrowUpRight;

            return (
              <Pressable
                key={tx.id}
                accessibilityRole="button"
                onPress={() => router.push('/(tabs)/transactions')}
                style={[
                  styles.txRow,
                  idx > 0 ? { borderTopColor: tokens.borderSubtle, borderTopWidth: 1 } : null,
                ]}
              >
                <View
                  style={[
                    styles.txIconCircle,
                    { backgroundColor: tokens.surfaceElevated, borderRadius: radii.full },
                  ]}
                >
                  <TxIcon size={16} color={amountColor} strokeWidth={2} />
                </View>
                <View style={styles.txInfo}>
                  <Text style={[styles.txTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                    {tx.merchantName || tx.note || catLabel}
                  </Text>
                  <Text style={[styles.txMeta, { color: tokens.textSecondary }]} numberOfLines={1}>
                    {catLabel} · {walletLabel}
                  </Text>
                </View>
                <Text style={[styles.txAmount, { color: amountColor }]}>
                  {isBalanceVisible
                    ? `${sign}${formatMoney(tx.amountMinor, tx.currencyCode)}`
                    : DEFAULT_BALANCE_MASK}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <ReminderOptInModal
        visible={showReminderOptIn}
        onAllowNotifications={() => void handleAllowReminders()}
        onDismiss={() => {
          setShowReminderOptIn(false);
          setReminderPromptDismissed(true);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    gap: spacing.md,
    paddingBottom: 96,
  },
  tickerStrip: {
    flexDirection: 'row',
    gap: 8,
  },
  tickerChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tickerItem: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  heroCard: {
    borderWidth: 1,
    gap: spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  balanceCol: {
    flex: 1,
    gap: 4,
  },
  heroLabel: {
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 13,
    fontWeight: '500',
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 32,
  },
  breakdownLink: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
    fontWeight: '600',
  },
  eyeButton: {
    width: TOUCH_TARGET_MIN_PX,
    height: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  safeBox: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    gap: 6,
  },
  safeHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  daysCaption: {
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 6,
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: '100%',
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: TOUCH_TARGET_GAP_MIN_PX,
    marginTop: 2,
  },
  quickActionPill: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  quickActionText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 12,
    fontWeight: '700',
  },
  shortcutRow: {
    flexDirection: 'row',
    gap: TOUCH_TARGET_GAP_MIN_PX,
  },
  shortcutCard: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX + 8,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shortcutText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    fontWeight: '600',
  },
  bannerCard: {
    borderWidth: 1,
    padding: spacing.md,
    gap: 8,
  },
  bannerTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
    fontWeight: '700',
  },
  bannerSubtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 13,
    lineHeight: 18,
  },
  bannerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  bannerPillBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 18,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  bannerBtnText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 13,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 16,
    fontWeight: '700',
  },
  linkBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  linkText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    fontWeight: '600',
  },
  listCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    gap: 12,
    minHeight: 62,
  },
  txIconCircle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txInfo: {
    flex: 1,
    gap: 2,
  },
  txTitle: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 14,
    fontWeight: '600',
  },
  txMeta: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 12,
  },
  txAmount: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
