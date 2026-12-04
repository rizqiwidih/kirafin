import {
  calculateDailySafeToSpend,
  computeRecordedTotalBalanceMinor,
  formatMoney,
  formatTimeLabel,
  getLocalDateParts,
  getPaydayCycleBounds,
  getUiCopy,
  getWalletCardHex,
  matchInternalTransfers,
  type TxType,
  translateCategoryLabel,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  Plus,
  ScanLine,
  Wallet,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { DockableWhiteSheet } from '../../src/components/DockableWhiteSheet';
import { NestedCurrencyText } from '../../src/components/NestedCurrencyText';
import { ReminderOptInModal } from '../../src/components/ReminderOptInModal';
import { ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { ActionPill } from '../../src/components/v2/ActionPill';
import { SectionHeader } from '../../src/components/v2/Headers';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useBillsQuery,
  useBudgetsQuery,
  useCategoriesQuery,
  useGoalsQuery,
  useInvalidateWorkspace,
  useMarketRatesQuery,
  useMergeTransferMutation,
  usePendingDraftsQuery,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { refreshFreeMarketRatesIfStale } from '../../src/services/marketRatesClient';
import {
  getReminderNotificationPermissionGranted,
  requestReminderNotificationPermission,
  syncScheduledReminders,
} from '../../src/services/reminderScheduler';
import {
  getNicknameInitials,
  useCaptureStore,
  usePreferencesStore,
  usePrivacyStore,
  useSessionStore,
} from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';
import { pushWidgetSnapshotUpdate } from '../../src/widget/widgetTaskHandler';
import { canUseLedger } from '../../src/workspace/permissions';

export default function HomeScreen() {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const router = useRouter();

  const workspaces = useSessionStore((s) => s.workspaces);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const user = useSessionStore((s) => s.user);
  const workspaceMembers = activeWorkspaceId
    ? mobileRepository.listWorkspaceMembers(activeWorkspaceId).filter((member) => !member.deletedAt)
    : [];
  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeWorkspaceId);
  const heroAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(heroAnim, {
      toValue: 1,
      duration: 320,
      useNativeDriver: true,
    }).start();
  }, [heroAnim]);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const toggleBalanceVisibility = usePrivacyStore((s) => s.toggleBalanceVisibility);
  const nickname = usePreferencesStore((s) => s.nickname);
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
  const [summarySlideIdx, setSummarySlideIdx] = useState(0);
  const [heroSize, setHeroSize] = useState({ width: 0, height: 0 });
  const lastAutoSaved = useCaptureStore((s) => s.lastAutoSaved);
  const setLastAutoSaved = useCaptureStore((s) => s.setLastAutoSaved);
  const invalidate = useInvalidateWorkspace();

  const isId = resolvedLocale === 'id';
  const copy = getUiCopy(resolvedLocale);
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const currencyCode = activeWs?.baseCurrency ?? 'IDR';
  const initials = getNicknameInitials(nickname, user.displayName);
  const cycleBounds = getPaydayCycleBounds({
    referenceIsoUtc: new Date().toISOString(),
    paydayDay: activeWs?.paydayDay ?? 1,
    weekendShift: activeWs?.paydayWeekendShift ?? 'none',
  });

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const budgetsQuery = useBudgetsQuery(activeWorkspaceId, cycleBounds.cycleKey);
  const billsQuery = useBillsQuery(activeWorkspaceId);
  const goalsQuery = useGoalsQuery(activeWorkspaceId);
  const pendingDraftsQuery = usePendingDraftsQuery(activeWorkspaceId);
  const ratesQuery = useMarketRatesQuery();
  const refetchRates = ratesQuery.refetch;
  const mergeTransfer = useMergeTransferMutation(activeWorkspaceId);

  useEffect(() => {
    if (!fxTickerEnabled) return;
    let mounted = true;
    void refreshFreeMarketRatesIfStale().then((res) => {
      if (mounted && res.refreshed) {
        void refetchRates();
      }
    });
    return () => {
      mounted = false;
    };
  }, [fxTickerEnabled, refetchRates]);

  const isLoading = walletsQuery.isLoading || transactionsQuery.isLoading;
  const errorObj = walletsQuery.error ?? transactionsQuery.error;

  const wallets = walletsQuery.data ?? [];
  const transactions = transactionsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const budgets = budgetsQuery.data ?? [];
  const bills = billsQuery.data ?? [];
  const goals = goalsQuery.data ?? [];
  const pendingDrafts = pendingDraftsQuery.data ?? [];
  const ratesMap = ratesQuery.data ?? {};
  const tickerEntries: Array<{
    readonly key: string;
    readonly label: string;
    readonly rate: number;
  }> = [];
  if (typeof ratesMap['GOLD:XAU_IDR_GRAM'] === 'number') {
    tickerEntries.push({
      key: 'GOLD:XAU_IDR_GRAM',
      label: isId ? 'Emas/gr' : 'Gold/g',
      rate: ratesMap['GOLD:XAU_IDR_GRAM'],
    });
  }
  for (const fxSym of ['FX:USD_IDR', 'FX:SGD_IDR', 'FX:JPY_IDR', 'FX:EUR_IDR', 'FX:AUD_IDR']) {
    const val = ratesMap[fxSym];
    if (typeof val === 'number') {
      tickerEntries.push({
        key: fxSym,
        label: fxSym.replace('FX:', '').replace('_IDR', ''),
        rate: val,
      });
    }
  }

  const stats = activeWorkspaceId
    ? mobileRepository.getOrInitGamificationStats(activeWorkspaceId, user.id)
    : null;
  const streakDays = stats?.currentStreakDays ?? 0;

  const totalLiquidMinor = computeRecordedTotalBalanceMinor(wallets, currencyCode);
  const primaryWallet = wallets[0] ?? null;
  const peekColor = primaryWallet ? getWalletCardHex(primaryWallet.colorToken) : '#0056A6';

  const cycleSpentMinor = transactions
    .filter(
      (tx) =>
        tx.type === 'expense' &&
        getLocalDateParts(tx.occurredAt).isoDate >= cycleBounds.startDate &&
        getLocalDateParts(tx.occurredAt).isoDate <= cycleBounds.endDate,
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
        categoryName: b.categoryId ? (catMap.get(b.categoryId) ?? 'Kategori') : 'Semua Pengeluaran',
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

  const cardWidth = Math.max(260, screenWidth - spacing.md * 2);

  function handleCarouselEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const idx = Math.round(event.nativeEvent.contentOffset.x / Math.max(cardWidth + spacing.sm, 1));
    setSummarySlideIdx(Math.max(0, Math.min(3, idx)));
  }

  const activeBillsCount = bills.filter((b) => Boolean(b.isActive)).length;

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: tokens.bg }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(106, insets.bottom + 94) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topAtmosphere}>
          <View style={[styles.topBar, { paddingHorizontal: spacing.md }]}>
            <View style={styles.headerLeftGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.common.settings}
                onPress={() => {
                  void triggerHaptic('light');
                  router.push('/settings');
                }}
                style={[
                  styles.avatarButton,
                  {
                    backgroundColor: tokens.avatarBg,
                    borderColor: tokens.accent,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Text style={[styles.avatarInitials, { color: tokens.avatarText }]}>
                  {initials}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void triggerHaptic('light');
                  router.push('/workspace/switcher');
                }}
                style={[
                  styles.workspacePill,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.workspacePillText, { color: tokens.textPrimary }]}
                >
                  {activeWs ? activeWs.name : 'Workspace'}
                </Text>
                <ChevronDown size={14} color={tokens.textSecondary} strokeWidth={2} />
              </Pressable>
            </View>

            <View style={styles.headerRightGroup}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void triggerHaptic('light');
                  router.push('/reports');
                }}
                style={[
                  styles.streakPill,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Flame size={14} color={tokens.accentText} strokeWidth={2.2} />
                <Text style={[styles.streakText, { color: tokens.textPrimary }]}>
                  {streakDays}h
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isId ? 'Antrean Notifikasi' : 'Notification Queue'}
                onPress={() => {
                  void triggerHaptic('light');
                  router.push('/notifications/queue');
                }}
                style={[
                  styles.roundIconBtn,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Bell size={17} color={tokens.textPrimary} strokeWidth={1.9} />
                {pendingDrafts.length > 0 ? (
                  <View style={[styles.bellDot, { backgroundColor: tokens.accent }]} />
                ) : null}
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isBalanceVisible ? 'Sembunyikan saldo' : 'Tampilkan saldo'}
                onPress={() => {
                  void triggerHaptic('light');
                  toggleBalanceVisibility();
                }}
                style={[
                  styles.roundIconBtn,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderRadius: radii.full,
                  },
                ]}
              >
                {isBalanceVisible ? (
                  <EyeOff size={17} color={tokens.textPrimary} strokeWidth={1.9} />
                ) : (
                  <Eye size={17} color={tokens.textPrimary} strokeWidth={1.9} />
                )}
              </Pressable>
            </View>
          </View>

          {fxTickerEnabled && tickerEntries.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: spacing.md }}
            >
              <View style={styles.tickerStrip}>
                {tickerEntries.map((item) => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    onPress={() => {
                      void triggerHaptic('light');
                      router.push('/planning/investments');
                    }}
                    style={[
                      styles.tickerChip,
                      {
                        backgroundColor: tokens.surface,
                        borderColor: tokens.borderSubtle,
                        borderWidth: 1,
                        borderRadius: radii.full,
                      },
                    ]}
                  >
                    <Text style={[styles.tickerItem, { color: tokens.textSecondary }]}>
                      {item.label}{' '}
                      <Text style={{ color: tokens.textPrimary }}>
                        {formatMoney(Math.round(item.rate), 'IDR')}
                      </Text>
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          ) : null}

          <Animated.View
            onLayout={(e) => {
              const nextWidth = Math.round(e.nativeEvent.layout.width);
              const nextHeight = Math.round(e.nativeEvent.layout.height);
              if (nextWidth > 0 && nextHeight > 0) {
                setHeroSize((prev) =>
                  prev.width === nextWidth && prev.height === nextHeight
                    ? prev
                    : { width: nextWidth, height: nextHeight },
                );
              }
            }}
            style={[
              styles.heroBand,
              {
                backgroundColor: tokens.accent,
                opacity: heroAnim,
                transform: [
                  {
                    translateY: heroAnim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }),
                  },
                ],
              },
            ]}
          >
            {heroSize.width > 0 && heroSize.height > 0 ? (
              <Svg
                pointerEvents="none"
                style={StyleSheet.absoluteFill}
                width={heroSize.width}
                height={heroSize.height}
                viewBox={`0 0 ${heroSize.width} ${heroSize.height}`}
              >
                <Defs>
                  <LinearGradient id="heroFill" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0" stopColor={tokens.gradientStart} />
                    <Stop offset="0.55" stopColor={tokens.accent} />
                    <Stop offset="1" stopColor={tokens.gradientMid} />
                  </LinearGradient>
                </Defs>
                <Rect width={heroSize.width} height={heroSize.height} fill="url(#heroFill)" />
              </Svg>
            ) : null}
            <View style={styles.heroLeft}>
              <Text style={[styles.heroLabel, { color: 'rgba(255,255,255,0.82)' }]}>
                {copy.home.recordedBalance}
              </Text>
              <NestedCurrencyText
                amountMinor={totalLiquidMinor}
                currencyCode={currencyCode}
                visible={isBalanceVisible}
                primarySize={44}
                prefixSize={20}
                tailSize={22}
                primaryColor="#FFFFFF"
                tailColor="rgba(255,255,255,0.72)"
              />

              {canUseLedger(activeRole) ? (
                <View style={styles.heroActionRow}>
                  <ActionPill
                    icon={Plus}
                    label={copy.home.quickLog}
                    onDark
                    onPress={() => {
                      void triggerHaptic('medium');
                      router.push('/quick-add/keypad');
                    }}
                  />
                  <ActionPill
                    icon={ArrowLeftRight}
                    label={copy.home.transferLabel}
                    onDark
                    onPress={() => {
                      void triggerHaptic('light');
                      router.push({ pathname: '/quick-add/keypad', params: { mode: 'transfer' } });
                    }}
                  />
                  <ActionPill
                    icon={ScanLine}
                    label={isId ? 'Pindai' : 'Scan'}
                    onDark
                    onPress={() => {
                      void triggerHaptic('light');
                      router.push('/quick-add/scan');
                    }}
                  />
                  <ActionPill
                    icon={Wallet}
                    label={isId ? 'e-Money' : 'e-Money'}
                    onDark
                    onPress={() => {
                      void triggerHaptic('light');
                      router.push('/wallets/scan-emoney');
                    }}
                  />
                </View>
              ) : null}
            </View>

            {wallets.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isId ? 'Buka menu Dompet' : 'Open Wallets'}
                onPress={() => {
                  void triggerHaptic('light');
                  router.push('/(tabs)/wallets');
                }}
                style={({ pressed }) => [
                  styles.walletPeekTab,
                  {
                    backgroundColor: peekColor,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <Wallet size={17} color="#FFFFFF" strokeWidth={2.1} />
                <Text style={styles.walletPeekCount}>{wallets.length}</Text>
                <ChevronLeft size={14} color="#FFFFFF" strokeWidth={2.3} />
              </Pressable>
            ) : null}
          </Animated.View>
        </View>

        {activeWorkspace && activeWorkspace.type !== 'personal' && workspaceMembers.length > 1 ? (
          <View style={styles.peopleBlock}>
            <SectionHeader
              title={isId ? 'Anggota' : 'People'}
              actionLabel={isId ? 'Kelola' : 'Manage'}
              onAction={() => router.push('/workspace/members')}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.peopleRow}
            >
              {workspaceMembers.map((member) => (
                <View key={member.id} style={styles.person}>
                  <View style={[styles.personAvatar, { backgroundColor: tokens.avatarBg }]}>
                    <Text style={[styles.personInitial, { color: tokens.avatarText }]}>
                      {member.userId.slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[styles.personName, { color: tokens.textSecondary }]}
                  >
                    {member.userId.slice(-6)}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.carouselBlock}>
          <ScrollView
            horizontal
            pagingEnabled
            decelerationRate="fast"
            snapToInterval={cardWidth + spacing.sm}
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleCarouselEnd}
            contentContainerStyle={styles.carouselScrollContent}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void triggerHaptic('light');
                router.push('/(tabs)/budget');
              }}
              style={[
                styles.summaryCard,
                {
                  width: cardWidth,
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.card,
                },
              ]}
            >
              <View style={styles.cardTopLine}>
                <Text style={[styles.cardEyebrow, { color: tokens.textSecondary }]}>
                  {copy.home.cycleSpending}
                </Text>
                <Text style={[styles.cardDateRange, { color: tokens.textMuted }]}>
                  {cycleBounds.startDate.slice(5)} · {cycleBounds.endDate.slice(5)}
                </Text>
              </View>
              <NestedCurrencyText
                amountMinor={cycleSpentMinor}
                currencyCode={currencyCode}
                visible
                primarySize={24}
                prefixSize={14}
                tailSize={15}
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
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void triggerHaptic('light');
                router.push('/(tabs)/budget');
              }}
              style={[
                styles.summaryCard,
                {
                  width: cardWidth,
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.card,
                },
              ]}
            >
              <View style={styles.cardTopLine}>
                <Text style={[styles.cardEyebrow, { color: tokens.textSecondary }]}>
                  {copy.home.dailySafeToSpend}
                </Text>
                <Text style={[styles.cardDateRange, { color: tokens.textMuted }]}>
                  {cycleBounds.daysRemaining} {copy.home.daysLeft}
                </Text>
              </View>
              <NestedCurrencyText
                amountMinor={safeToSpend.dailySafeMinor}
                currencyCode={currencyCode}
                visible
                primarySize={24}
                prefixSize={14}
                tailSize={15}
                primaryColor={tokens.accentText}
              />
              <Text style={[styles.cardCaption, { color: tokens.textMuted }]}>
                {isId ? 'Ketuk untuk atur batas kategori' : 'Tap to manage category budgets'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void triggerHaptic('light');
                router.push('/reports');
              }}
              style={[
                styles.summaryCard,
                {
                  width: cardWidth,
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.card,
                },
              ]}
            >
              <View style={styles.cardTopLine}>
                <Text style={[styles.cardEyebrow, { color: tokens.textSecondary }]}>
                  {copy.home.netWorthAndAssets}
                </Text>
                <Text style={[styles.cardDateRange, { color: tokens.textMuted }]}>
                  {wallets.length} {copy.home.walletsTab}
                </Text>
              </View>
              <NestedCurrencyText
                amountMinor={totalLiquidMinor}
                currencyCode={currencyCode}
                visible
                primarySize={24}
                prefixSize={14}
                tailSize={15}
              />
              <Text style={[styles.cardCaption, { color: tokens.accentText }]}>
                {copy.home.reportsShortcut} ›
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void triggerHaptic('light');
                router.push('/planning');
              }}
              style={[
                styles.summaryCard,
                {
                  width: cardWidth,
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.card,
                },
              ]}
            >
              <View style={styles.cardTopLine}>
                <Text style={[styles.cardEyebrow, { color: tokens.textSecondary }]}>
                  {copy.home.billsAndGoals}
                </Text>
                <Text style={[styles.cardDateRange, { color: tokens.textMuted }]}>
                  {goals.length} {isId ? 'Target' : 'Goals'}
                </Text>
              </View>
              <Text style={[styles.bigCountText, { color: tokens.textPrimary }]}>
                {activeBillsCount} {isId ? 'Tagihan Aktif' : 'Active Bills'}
              </Text>
              <Text style={[styles.cardCaption, { color: tokens.accentText }]}>
                {copy.home.planningShortcut} ›
              </Text>
            </Pressable>
          </ScrollView>

          <View style={styles.dotsRow}>
            {[0, 1, 2, 3].map((dotIdx) => {
              const active = summarySlideIdx === dotIdx;
              return (
                <View
                  key={dotIdx}
                  style={[
                    styles.dot,
                    {
                      width: active ? 20 : 6,
                      backgroundColor: active ? tokens.accent : tokens.borderSubtle,
                    },
                  ]}
                />
              );
            })}
          </View>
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
              {isId ? 'Tercatat otomatis dari notifikasi' : 'Auto-logged from notification'}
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
                <Text style={[styles.bannerBtnText, { color: '#111111' }]}>
                  {isId ? 'Batalkan' : 'Undo'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setLastAutoSaved(null)}
                style={[
                  styles.bannerPillBtn,
                  { backgroundColor: tokens.surfaceElevated, borderRadius: radii.full },
                ]}
              >
                <Text style={[styles.bannerBtnText, { color: tokens.textPrimary }]}>
                  {copy.common.save}
                </Text>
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
              {isId ? 'Draft Notifikasi' : 'Notification Drafts'} ({pendingDrafts.length})
            </Text>
            <Text style={[styles.bannerSubtitle, { color: tokens.textSecondary }]}>
              {pendingDrafts[0]?.parsedMerchant ?? (isId ? 'Transaksi Bank' : 'Bank Transaction')}:{' '}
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
              <Text style={[styles.bannerBtnText, { color: tokens.onAccent }]}>
                {isId ? 'Tinjau Draft' : 'Review Drafts'}
              </Text>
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
              {isId ? 'Terdeteksi transfer antar dompet' : 'Internal transfer detected'}
            </Text>
            <Text style={[styles.bannerSubtitle, { color: tokens.textSecondary }]}>
              {isId ? 'Gabungkan' : 'Merge'}{' '}
              {formatMoney(topTransferMatch.transferAmountMinor, currencyCode)}{' '}
              {isId ? 'dari' : 'from'}{' '}
              {walletNameById.get(topTransferMatch.sourceWalletId) ?? 'Dompet'} {isId ? 'ke' : 'to'}{' '}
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
              <Text style={[styles.bannerBtnText, { color: tokens.onAccent }]}>
                {isId ? 'Gabung Transfer' : 'Merge Transfer'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        <DockableWhiteSheet
          title={copy.home.recentTransactions}
          collapsedHint={
            recentFive.length > 0
              ? isId
                ? `${recentFive.length} transaksi terbaru tersedia · ketuk untuk buka`
                : `${recentFive.length} recent transactions · tap to expand`
              : isId
                ? 'Ketuk untuk lihat atau catat transaksi'
                : 'Tap to view or log transactions'
          }
          headerRight={
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void triggerHaptic('light');
                router.push('/(tabs)/transactions');
              }}
              style={styles.sheetViewAllBtn}
            >
              <Text style={[styles.sheetViewAllText, { color: tokens.sheetTextSecondary }]}>
                {copy.home.viewAll}
              </Text>
              <ChevronRight size={15} color={tokens.sheetTextSecondary} strokeWidth={2.2} />
            </Pressable>
          }
        >
          {isLoading ? (
            <LoadingStateCard label={copy.common.loadingData} />
          ) : errorObj ? (
            <ErrorStateCard
              title={isId ? 'Gagal memuat data lokal' : 'Failed to load local data'}
              cause={errorObj instanceof Error ? errorObj.message : 'Database error'}
              retryLabel={copy.common.retry}
              onRetry={() => {
                void walletsQuery.refetch();
                void transactionsQuery.refetch();
              }}
            />
          ) : recentFive.length === 0 ? (
            <View
              style={[
                styles.sheetEmptyBox,
                { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
              ]}
            >
              <Text style={[styles.sheetEmptyTitle, { color: tokens.sheetTextPrimary }]}>
                {isId ? 'Belum ada transaksi tercatat' : 'No transactions yet'}
              </Text>
              <Text style={[styles.sheetEmptyDesc, { color: tokens.sheetTextSecondary }]}>
                {isId
                  ? 'Ketuk tombol + Catat di atas untuk mencatat pemasukan atau pengeluaran pertama Anda.'
                  : 'Tap + Log above to record your first income or expense.'}
              </Text>
              {canUseLedger(activeRole) ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/quick-add/keypad')}
                  style={[
                    styles.sheetEmptyCta,
                    { backgroundColor: tokens.accent, borderRadius: radii.full },
                  ]}
                >
                  <Text style={[styles.bannerBtnText, { color: tokens.onAccent }]}>
                    {isId ? 'Catat Transaksi Pertama' : 'Log First Transaction'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View
              style={[
                styles.sheetListCard,
                {
                  backgroundColor: tokens.sheetSurface,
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
                  ? tokens.sheetTextPrimary
                  : isIncome
                    ? '#16A34A'
                    : '#E11D48';
                const rawCatLabel = tx.categoryId
                  ? (categoryNameById.get(tx.categoryId) ?? (isId ? 'Kategori' : 'Category'))
                  : tx.isSplitParent
                    ? isId
                      ? 'Split Kategori'
                      : 'Split Category'
                    : tx.type === 'transfer'
                      ? 'Transfer'
                      : isId
                        ? 'Penyesuaian'
                        : 'Adjustment';
                const catLabel = translateCategoryLabel(rawCatLabel, resolvedLocale);
                const walletLabel = walletNameById.get(tx.walletId) ?? (isId ? 'Dompet' : 'Wallet');
                const TxIcon = isTransfer
                  ? ArrowLeftRight
                  : isIncome
                    ? ArrowDownLeft
                    : ArrowUpRight;

                return (
                  <Pressable
                    key={tx.id}
                    accessibilityRole="button"
                    onPress={() => router.push('/(tabs)/transactions')}
                    style={[
                      styles.txRow,
                      idx > 0 ? { borderTopColor: tokens.sheetBorder, borderTopWidth: 1 } : null,
                    ]}
                  >
                    <View
                      style={[
                        styles.txIconCircle,
                        { backgroundColor: tokens.sheetBg, borderRadius: radii.full },
                      ]}
                    >
                      <TxIcon size={16} color={amountColor} strokeWidth={2.1} />
                    </View>
                    <View style={styles.txInfo}>
                      <Text
                        style={[styles.txTitle, { color: tokens.sheetTextPrimary }]}
                        numberOfLines={1}
                      >
                        {tx.merchantName || tx.note || catLabel}
                      </Text>
                      <Text
                        style={[styles.txMeta, { color: tokens.sheetTextSecondary }]}
                        numberOfLines={1}
                      >
                        {catLabel} · {walletLabel} · {formatTimeLabel(tx.occurredAt)}
                      </Text>
                    </View>
                    <Text style={[styles.txAmount, { color: amountColor }]}>
                      {`${sign}${formatMoney(tx.amountMinor, tx.currencyCode)}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </DockableWhiteSheet>
      </ScrollView>

      <ReminderOptInModal
        visible={showReminderOptIn}
        onAllowNotifications={() => void handleAllowReminders()}
        onDismiss={() => {
          setShowReminderOptIn(false);
          setReminderPromptDismissed(true);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  content: {
    gap: spacing.md,
  },
  topAtmosphere: {
    paddingTop: spacing.xs,
    gap: spacing.md,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  avatarButton: {
    width: TOUCH_TARGET_MIN_PX,
    height: TOUCH_TARGET_MIN_PX,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: 'Sora_700Bold',
    fontSize: 15,
  },
  workspacePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: TOUCH_TARGET_MIN_PX,
    maxWidth: 136,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  workspacePillText: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 13,
    flexShrink: 1,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 38,
    paddingHorizontal: 10,
    borderWidth: 1,
  },
  streakText: {
    fontFamily: 'Sora_700Bold',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  roundIconBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 9999,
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
    fontFamily: 'Sora_600SemiBold',
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  heroBand: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.sm,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
    marginHorizontal: spacing.md,
  },
  heroLeft: {
    flex: 1,
    gap: 8,
    paddingVertical: 6,
  },
  heroLabel: {
    fontFamily: 'Sora_500Medium',
    fontSize: 13,
  },
  peopleBlock: {
    gap: spacing.xs,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  peopleRow: { gap: spacing.md, paddingVertical: spacing.xs },
  person: { width: 64, alignItems: 'center', gap: 6 },
  personAvatar: {
    width: 48,
    height: 48,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personInitial: { fontSize: 14, fontWeight: '700' },
  personName: { fontSize: 11 },
  heroActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 10,
  },
  heroPrimaryPill: {
    minHeight: 44,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroPrimaryText: {
    fontFamily: 'Sora_700Bold',
    fontSize: 14,
  },
  heroSecondaryPill: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroSecondaryText: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 13,
  },
  walletPeekTab: {
    width: 58,
    minHeight: 96,
    borderTopLeftRadius: 22,
    borderBottomLeftRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingLeft: 4,
    elevation: 4,
  },
  walletPeekCount: {
    fontFamily: 'Sora_700Bold',
    fontSize: 14,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  carouselBlock: {
    gap: 10,
  },
  carouselScrollContent: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  summaryCard: {
    borderWidth: 1,
    padding: spacing.md,
    gap: 8,
    justifyContent: 'center',
  },
  cardTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardEyebrow: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 13,
  },
  cardDateRange: {
    fontFamily: 'Sora_500Medium',
    fontSize: 11,
  },
  bigCountText: {
    fontFamily: 'Sora_700Bold',
    fontSize: 22,
  },
  cardCaption: {
    fontFamily: 'Sora_500Medium',
    fontSize: 12,
  },
  progressTrack: {
    height: 7,
    width: '100%',
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: '100%',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    height: 6,
    borderRadius: 9999,
  },
  bannerCard: {
    marginHorizontal: spacing.md,
    borderWidth: 1,
    padding: spacing.md,
    gap: 8,
  },
  bannerTitle: {
    fontFamily: 'Sora_700Bold',
    fontSize: 14,
  },
  bannerSubtitle: {
    fontFamily: 'Sora_400Regular',
    fontSize: 13,
  },
  bannerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  bannerPillBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  bannerBtnText: {
    fontFamily: 'Sora_700Bold',
    fontSize: 13,
  },
  whiteSheetContainer: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: spacing.md,
    paddingTop: 12,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
    minHeight: 280,
  },
  sheetDragHandle: {
    width: 36,
    height: 4,
    borderRadius: 9999,
    backgroundColor: '#D4D4D8',
    alignSelf: 'center',
    marginBottom: 4,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetTitle: {
    fontFamily: 'Sora_700Bold',
    fontSize: 17,
  },
  sheetViewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TOUCH_TARGET_MIN_PX,
    gap: 2,
    paddingLeft: 8,
  },
  sheetViewAllText: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 13,
  },
  sheetListCard: {
    overflow: 'hidden',
  },
  sheetEmptyBox: {
    padding: spacing.lg,
    alignItems: 'center',
    gap: 8,
  },
  sheetEmptyTitle: {
    fontFamily: 'Sora_700Bold',
    fontSize: 15,
    textAlign: 'center',
  },
  sheetEmptyDesc: {
    fontFamily: 'Sora_400Regular',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  sheetEmptyCta: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
  },
  txIconCircle: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txInfo: {
    flex: 1,
    gap: 2,
  },
  txTitle: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 14,
  },
  txMeta: {
    fontFamily: 'Sora_400Regular',
    fontSize: 12,
  },
  txAmount: {
    fontFamily: 'Sora_700Bold',
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
});
