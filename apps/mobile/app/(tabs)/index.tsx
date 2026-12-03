import {
  calculateDailySafeToSpend,
  computeRecordedTotalBalanceMinor,
  DEFAULT_BALANCE_MASK,
  formatMoney,
  getPaydayCycleBounds,
  matchInternalTransfers,
  type TxType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      {fxTickerEnabled && fxTickerPairs.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.tickerStrip}>
            {fxTickerPairs.map(([sym, rate]) => (
              <Text key={sym} style={[styles.tickerItem, { color: tokens.textSecondary }]}>
                {sym.replace('FX:', '').replace('_', '/')} {formatMoney(Math.round(rate), 'IDR')}
              </Text>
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
            borderRadius: radii.md,
            padding: spacing.lg,
          },
        ]}
      >
        <View style={styles.heroTopRow}>
          <View>
            <Text style={[styles.heroLabel, { color: tokens.textSecondary }]}>
              Recorded Balance
            </Text>
            <Text style={[styles.heroBalance, { color: tokens.textPrimary }]}>
              {isBalanceVisible
                ? formatMoney(totalLiquidMinor, currencyCode)
                : DEFAULT_BALANCE_MASK}
            </Text>
            {activeRole !== 'child' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/(tabs)/wallets')}
                style={{ paddingVertical: 4 }}
              >
                <Text style={[styles.breakdownLink, { color: tokens.accentText }]}>
                  Recorded balance breakdown
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ checked: isBalanceVisible }}
            accessibilityLabel={isBalanceVisible ? 'Hide Balance' : 'Show Balance'}
            onPress={toggleBalanceVisibility}
            style={({ pressed }) => [
              styles.eyeButton,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.borderControl,
                borderRadius: radii.full,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text style={[styles.eyeButtonText, { color: tokens.textPrimary }]}>
              {isBalanceVisible ? 'Hide' : 'Show'}
            </Text>
          </Pressable>
        </View>

        <View style={[styles.safeBox, { borderTopColor: tokens.borderSubtle }]}>
          <Text style={[styles.heroLabel, { color: tokens.textSecondary }]}>
            Daily Safe-to-Spend ({cycleBounds.daysRemaining} days left in cycle)
          </Text>
          <Text style={[styles.safeAmount, { color: tokens.accentText }]}>
            {isBalanceVisible
              ? formatMoney(safeToSpend.dailySafeMinor, currencyCode)
              : DEFAULT_BALANCE_MASK}
          </Text>
        </View>

        {activeRole !== 'viewer' ? (
          <>
            <View style={styles.quickActionsRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/quick-add/keypad')}
                style={[
                  styles.quickActionBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.sm },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.onAccent }]}>
                  Add Transaction
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/quick-add/voice')}
                style={[
                  styles.quickActionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>Voice</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/quick-add/scan')}
                style={[
                  styles.quickActionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>Scan</Text>
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/notifications/rules')}
              style={[
                styles.quickActionBtn,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.borderControl,
                  borderWidth: 1,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>
                Bank Notification Capture & Rules
              </Text>
            </Pressable>
            <View style={styles.quickActionsRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/ai/chat')}
                style={[
                  styles.quickActionBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.sm },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.onAccent }]}>Ask Kira</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/ai/settings')}
                style={[
                  styles.quickActionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>
                  AI Settings
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/settings/language-tone')}
                style={[
                  styles.quickActionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>
                  Language & Tone
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/settings/reminders')}
                style={[
                  styles.quickActionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>
                  Reminders
                </Text>
              </Pressable>
            </View>
            <View style={styles.quickActionsRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/reports')}
                style={[
                  styles.quickActionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>Reports</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/planning')}
                style={[
                  styles.quickActionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>
                  Planning
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/planning/investments')}
                style={[
                  styles.quickActionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>Invest</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/import-export')}
                style={[
                  styles.quickActionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>Import</Text>
              </Pressable>
            </View>
          </>
        ) : null}
      </View>

      {lastAutoSaved && activeWorkspaceId ? (
        <View
          style={[
            styles.transferBanner,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.accent,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.transferTitle, { color: tokens.textPrimary }]}>
            Auto-saved from notification
          </Text>
          <Text style={[styles.transferSubtitle, { color: tokens.textSecondary }]}>
            {lastAutoSaved.summary}
          </Text>
          <View style={styles.quickActionsRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                mobileRepository.undoAutoSavedTransaction(
                  activeWorkspaceId,
                  lastAutoSaved.transactionId,
                );
                setLastAutoSaved(null);
                void invalidate(activeWorkspaceId);
              }}
              style={[
                styles.mergeBtn,
                { backgroundColor: tokens.expense, borderRadius: radii.sm, flex: 1 },
              ]}
            >
              <Text style={[styles.quickActionText, { color: tokens.onAccent }]}>1-Tap Undo</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setLastAutoSaved(null)}
              style={[
                styles.mergeBtn,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.borderControl,
                  borderWidth: 1,
                  borderRadius: radii.sm,
                  flex: 1,
                },
              ]}
            >
              <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>Keep</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {pendingDrafts.length > 0 ? (
        <View
          style={[
            styles.transferBanner,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.warning,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.transferTitle, { color: tokens.textPrimary }]}>
            Pending Notification Drafts ({pendingDrafts.length})
          </Text>
          <Text style={[styles.transferSubtitle, { color: tokens.textSecondary }]}>
            {pendingDrafts[0]?.parsedMerchant ?? 'Bank transaction'}:{' '}
            {formatMoney(pendingDrafts[0]?.parsedAmountMinor ?? 0, 'IDR')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/notifications/queue')}
            style={[styles.mergeBtn, { backgroundColor: tokens.accent, borderRadius: radii.sm }]}
          >
            <Text style={[styles.quickActionText, { color: tokens.onAccent }]}>
              Review Draft Queue
            </Text>
          </Pressable>
        </View>
      ) : null}

      {topTransferMatch ? (
        <View
          style={[
            styles.transferBanner,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.accentText,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.transferTitle, { color: tokens.textPrimary }]}>
            Possible internal transfer detected
          </Text>
          <Text style={[styles.transferSubtitle, { color: tokens.textSecondary }]}>
            Merge {formatMoney(topTransferMatch.transferAmountMinor, currencyCode)} from{' '}
            {walletNameById.get(topTransferMatch.sourceWalletId) ?? 'Wallet'} to{' '}
            {walletNameById.get(topTransferMatch.targetWalletId) ?? 'Wallet'}?
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => mergeTransfer.mutate(topTransferMatch)}
            style={[styles.mergeBtn, { backgroundColor: tokens.accent, borderRadius: radii.sm }]}
          >
            <Text style={[styles.quickActionText, { color: tokens.onAccent }]}>
              Merge as Transfer
            </Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Recent Transactions
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(tabs)/transactions')}
          style={styles.linkBtn}
        >
          <Text style={[styles.linkText, { color: tokens.accentText }]}>View All</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <LoadingStateCard label="Loading workspace summary" />
      ) : errorObj ? (
        <ErrorStateCard
          title="Could not load local ledger"
          cause={errorObj instanceof Error ? errorObj.message : 'Unknown database error'}
          onRetry={() => {
            void walletsQuery.refetch();
            void transactionsQuery.refetch();
          }}
        />
      ) : recentFive.length === 0 ? (
        <EmptyStateCard
          title="No transactions in this cycle yet"
          cause="Tap + to record your first expense, income, or transfer."
          actionLabel={activeRole !== 'viewer' ? 'Add Transaction' : undefined}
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
              ? (categoryNameById.get(tx.categoryId) ?? 'Category')
              : tx.isSplitParent
                ? 'Split Categories'
                : tx.type === 'transfer'
                  ? 'Transfer'
                  : 'Adjustment';
            const walletLabel = walletNameById.get(tx.walletId) ?? 'Wallet';

            return (
              <View
                key={tx.id}
                style={[
                  styles.txRow,
                  idx > 0 ? { borderTopColor: tokens.borderSubtle, borderTopWidth: 1 } : null,
                ]}
              >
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
              </View>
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
  scroll: {
    flex: 1,
  },
  content: {
    gap: spacing.md,
    paddingBottom: 40,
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
  heroLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  heroBalance: {
    fontSize: 32,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  eyeButton: {
    minWidth: TOUCH_TARGET_MIN_PX,
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 14,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  eyeButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  safeBox: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    gap: 4,
  },
  safeAmount: {
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: TOUCH_TARGET_GAP_MIN_PX,
    marginTop: 4,
  },
  quickActionBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  quickActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  transferBanner: {
    borderWidth: 1,
    gap: 8,
  },
  transferTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  transferSubtitle: {
    fontSize: 13,
  },
  mergeBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 16,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  linkBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    minWidth: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
  },
  listCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    gap: 12,
  },
  txInfo: {
    flex: 1,
    gap: 2,
  },
  txTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  txMeta: {
    fontSize: 12,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  tickerStrip: {
    flexDirection: 'row',
    gap: 14,
    paddingBottom: 4,
  },
  tickerItem: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  breakdownLink: {
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
    marginTop: 4,
  },
});
