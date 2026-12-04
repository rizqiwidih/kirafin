import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import {
  computeReconciliationDelta,
  computeRecordedTotalBalanceMinor,
  DEFAULT_BALANCE_MASK,
  formatDateTimeLabel,
  formatMoney,
  getPaydayCycleBounds,
  getUiCopy,
  getWalletCardHex,
  organizeWalletsForDisplay,
  translateCategoryLabel,
  type WalletEntity,
  type WalletGroupEntity,
  type WalletTextColorMode,
  type WalletType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Plus,
  Scale,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { DockableWhiteSheet } from '../../src/components/DockableWhiteSheet';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { WalletCardPreview } from '../../src/components/WalletCardPreview';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useCategoriesQuery,
  useInvalidateWorkspace,
  useTransactionsQuery,
  useWalletGroupsQuery,
  useWalletLocalMediaQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, usePrivacyStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

export default function WalletsScreen() {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const workspaces = useSessionStore((s) => s.workspaces);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const copy = getUiCopy(locale);
  const isId = locale === 'id';

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const cycleBounds = getPaydayCycleBounds({
    referenceIsoUtc: new Date().toISOString(),
    paydayDay: activeWs?.paydayDay ?? 1,
  });

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const groupsQuery = useWalletGroupsQuery(activeWorkspaceId);
  const mediaQuery = useWalletLocalMediaQuery();
  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);

  const wallets = walletsQuery.data ?? [];
  const groups = groupsQuery.data ?? [];
  const mediaMap = mediaQuery.data ?? {};
  const transactions = transactionsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [reconcileWalletId, setReconcileWalletId] = useState<string | null>(null);
  const [actualBalanceInput, setActualBalanceInput] = useState('');
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [emoneyStackExpanded, setEmoneyStackExpanded] = useState(false);

  const canManage = activeRole === 'admin' || activeRole === 'co_admin';
  const canScanEmoney =
    canManage ||
    (activeRole === 'child' && wallets.some((w) => w.type === 'e_money' && !w.deletedAt));

  const typedWallets: WalletEntity[] = wallets.map((w) => ({
    ...w,
    type: w.type as WalletType,
    textColorMode: (w.textColorMode as WalletTextColorMode) ?? 'auto',
    emoneyIssuer: (w.emoneyIssuer as WalletEntity['emoneyIssuer']) ?? null,
    includeInTotalBalance: Boolean(w.includeInTotalBalance),
    showNameOnCard: Boolean(w.showNameOnCard),
    showLogoOnCard: Boolean(w.showLogoOnCard),
    isArchived: Boolean(w.isArchived),
  }));

  const typedGroups: WalletGroupEntity[] = groups.map((g) => ({
    ...g,
  }));

  const sections = organizeWalletsForDisplay({
    wallets: typedWallets,
    groups: typedGroups,
  });

  const orderedCards = [
    ...sections.ungroupedLiquid,
    ...sections.groupedSections.flatMap((s) => s.wallets),
    ...sections.emoneyCards,
    ...sections.creditAndPaylater,
    ...sections.investmentWallets,
  ];
  const selectedWallet =
    orderedCards.find((w) => w.id === selectedWalletId) ?? orderedCards[0] ?? null;

  const selectedWalletTxs = selectedWallet
    ? transactions.filter(
        (tx) => tx.walletId === selectedWallet.id || tx.counterpartyWalletId === selectedWallet.id,
      )
    : [];

  let selectedInflowMinor = 0;
  let selectedOutflowMinor = 0;
  if (selectedWallet) {
    for (const tx of selectedWalletTxs) {
      const day = tx.occurredAt.slice(0, 10);
      if (day < cycleBounds.startDate || day > cycleBounds.endDate) continue;
      if (tx.type === 'income' && tx.walletId === selectedWallet.id) {
        selectedInflowMinor += tx.amountMinor;
      } else if (tx.type === 'expense' && tx.walletId === selectedWallet.id) {
        selectedOutflowMinor += tx.amountMinor;
      } else if (tx.type === 'transfer') {
        if (tx.walletId === selectedWallet.id) {
          selectedOutflowMinor += tx.amountMinor + tx.feeMinor;
        } else if (tx.counterpartyWalletId === selectedWallet.id) {
          selectedInflowMinor += tx.amountMinor;
        }
      }
    }
  }

  const recordedTotalMinor = computeRecordedTotalBalanceMinor(typedWallets);
  const reconcileTarget = wallets.find((w) => w.id === reconcileWalletId) ?? null;
  const parsedActualMinor =
    actualBalanceInput.trim().length > 0
      ? Number.parseInt(actualBalanceInput.replace(/[^0-9-]/g, ''), 10) || 0
      : null;

  const deltaPreview =
    reconcileTarget && parsedActualMinor !== null
      ? computeReconciliationDelta(reconcileTarget.cachedBalanceMinor, parsedActualMinor)
      : null;

  async function handleSaveReconcile() {
    if (!activeWorkspaceId || !reconcileTarget || parsedActualMinor === null) return;
    void triggerHaptic('success');
    mobileRepository.reconcileWalletBalanceWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId: reconcileTarget.id,
      actualPhysicalBalanceMinor: parsedActualMinor,
      createdBy: userId,
    });
    setReconcileWalletId(null);
    setActualBalanceInput('');
    await invalidate(activeWorkspaceId);
  }

  async function handleToggleInclude(walletId: string, nextVal: boolean) {
    if (!activeWorkspaceId || !canManage) return;
    void triggerHaptic('light');
    mobileRepository.updateWalletWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId,
      includeInTotalBalance: nextVal,
    });
    await invalidate(activeWorkspaceId);
  }

  const selectedMedia = selectedWallet ? mediaMap[selectedWallet.id] : undefined;

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: tokens.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(108, insets.bottom + 94) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerSection}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>
              {copy.home.walletsTab}
            </Text>
            <View style={styles.headerButtons}>
              {canScanEmoney ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void triggerHaptic('light');
                    router.push('/wallets/scan-emoney');
                  }}
                  style={[
                    styles.secondaryHeaderBtn,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderSubtle,
                      borderRadius: radii.full,
                    },
                  ]}
                >
                  <CreditCard size={14} color={tokens.textPrimary} strokeWidth={2} />
                  <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                    {isId ? 'Pindai NFC' : 'Scan NFC'}
                  </Text>
                </Pressable>
              ) : null}
              {canManage ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void triggerHaptic('light');
                    router.push('/wallets/add');
                  }}
                  style={[
                    styles.addBtn,
                    { backgroundColor: tokens.accent, borderRadius: radii.full },
                  ]}
                >
                  <Plus size={14} color={tokens.onAccent} strokeWidth={2.4} />
                  <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                    {isId ? 'Tambah' : 'Add'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          {activeRole !== 'child' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setSummaryExpanded((prev) => !prev)}
              style={[
                styles.collapsibleBar,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              <View style={styles.collapsibleLeft}>
                <Text style={[styles.collapsibleLabel, { color: tokens.textSecondary }]}>
                  {orderedCards.length} {isId ? 'dompet' : 'wallets'} ·{' '}
                  {isBalanceVisible ? formatMoney(recordedTotalMinor, 'IDR') : DEFAULT_BALANCE_MASK}
                </Text>
              </View>
              <View style={styles.collapsibleRight}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowBreakdown(true)}
                  style={styles.rincianChip}
                >
                  <Text style={[styles.btnText, { color: tokens.accentText }]}>
                    {isId ? 'Rincian' : 'Filter'}
                  </Text>
                </Pressable>
                {summaryExpanded ? (
                  <ChevronUp size={16} color={tokens.textSecondary} strokeWidth={2} />
                ) : (
                  <ChevronDown size={16} color={tokens.textSecondary} strokeWidth={2} />
                )}
              </View>
            </Pressable>
          ) : null}

          {summaryExpanded && activeRole !== 'child' ? (
            <View
              style={[
                styles.expandedSummaryBox,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              {orderedCards.map((w) => (
                <Pressable
                  key={w.id}
                  accessibilityRole="button"
                  onPress={() => setSelectedWalletId(w.id)}
                  style={styles.expandedSummaryRow}
                >
                  <Text style={[styles.creditMeta, { color: tokens.textPrimary }]}>{w.name}</Text>
                  <Text style={[styles.creditMeta, { color: tokens.textSecondary }]}>
                    {isBalanceVisible
                      ? formatMoney(w.cachedBalanceMinor, w.currencyCode)
                      : DEFAULT_BALANCE_MASK}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => setEmoneyStackExpanded((prev) => !prev)}
            style={[
              styles.collapsibleBar,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.md,
              },
            ]}
          >
            <Text style={[styles.collapsibleLabel, { color: tokens.textPrimary }]}>
              {isId ? 'Kartu e-money' : 'E-money cards'} ({sections.emoneyCards.length}) ·{' '}
              {isBalanceVisible
                ? formatMoney(sections.emoneyTotalMinor, 'IDR')
                : DEFAULT_BALANCE_MASK}
            </Text>
            {emoneyStackExpanded ? (
              <ChevronUp size={16} color={tokens.accentText} strokeWidth={2.2} />
            ) : (
              <ChevronDown size={16} color={tokens.accentText} strokeWidth={2.2} />
            )}
          </Pressable>

          {emoneyStackExpanded ? (
            <View
              style={[
                styles.expandedSummaryBox,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              {sections.emoneyCards.length === 0 ? (
                <View style={styles.emoneyEmptyRow}>
                  <Text style={[styles.creditMeta, { color: tokens.textSecondary }]}>
                    {isId ? 'Belum ada kartu e-money terdaftar.' : 'No e-money cards yet.'}
                  </Text>
                  {canScanEmoney ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push('/wallets/scan-emoney')}
                      style={[
                        styles.smallPillBtn,
                        { backgroundColor: tokens.accent, borderRadius: radii.full },
                      ]}
                    >
                      <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                        {isId ? 'Tempel Kartu e-money' : 'Tap e-money Card'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                sections.emoneyCards.map((card) => (
                  <Pressable
                    key={card.id}
                    accessibilityRole="button"
                    onPress={() => setSelectedWalletId(card.id)}
                    style={styles.expandedSummaryRow}
                  >
                    <Text style={[styles.creditMeta, { color: tokens.textPrimary }]}>
                      {card.name}
                    </Text>
                    <Text style={[styles.creditMeta, { color: tokens.accentText }]}>
                      {isBalanceVisible
                        ? formatMoney(card.cachedBalanceMinor, card.currencyCode)
                        : DEFAULT_BALANCE_MASK}
                    </Text>
                  </Pressable>
                ))
              )}
            </View>
          ) : null}
        </View>

        {walletsQuery.isLoading ? (
          <View style={styles.paddedBlock}>
            <LoadingStateCard label={copy.common.loadingData} />
          </View>
        ) : walletsQuery.error ? (
          <View style={styles.paddedBlock}>
            <ErrorStateCard
              title={isId ? 'Gagal memuat daftar dompet' : 'Failed to load wallets'}
              cause={
                walletsQuery.error instanceof Error ? walletsQuery.error.message : 'Database error'
              }
              retryLabel={copy.common.retry}
              onRetry={() => void walletsQuery.refetch()}
            />
          </View>
        ) : !selectedWallet ? (
          <View style={styles.paddedBlock}>
            <EmptyStateCard
              title={isId ? 'Belum ada dompet' : 'No wallets yet'}
              cause={
                activeRole === 'child'
                  ? 'Minta Admin workspace untuk menugaskan dompet uang saku atau e-money.'
                  : 'Tambahkan dompet pertama atau pindai kartu e-money NFC Anda.'
              }
              actionLabel={canManage ? (isId ? 'Tambah Dompet' : 'Add Wallet') : undefined}
              onAction={canManage ? () => router.push('/wallets/add') : undefined}
            />
          </View>
        ) : (
          <>
            {orderedCards.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.walletChipRow}
              >
                {orderedCards.map((w) => {
                  const active = w.id === selectedWallet.id;
                  const hex = getWalletCardHex(w.colorToken);
                  return (
                    <Pressable
                      key={w.id}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        void triggerHaptic('light');
                        setSelectedWalletId(w.id);
                      }}
                      style={[
                        styles.walletTabChip,
                        {
                          backgroundColor: active ? hex : tokens.surface,
                          borderColor: active ? hex : tokens.borderSubtle,
                          borderRadius: radii.full,
                        },
                      ]}
                    >
                      <View
                        style={[styles.walletTabDot, { backgroundColor: active ? '#FFFFFF' : hex }]}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.walletTabText,
                          { color: active ? '#FFFFFF' : tokens.textPrimary },
                        ]}
                      >
                        {w.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <View style={styles.focusedCardWrap}>
              <WalletCardPreview
                name={selectedWallet.name}
                type={selectedWallet.type}
                currencyCode={selectedWallet.currencyCode}
                balanceMinor={selectedWallet.cachedBalanceMinor}
                isBalanceVisible={isBalanceVisible}
                colorToken={selectedWallet.colorToken}
                iconKey={selectedWallet.iconKey}
                textColorMode={selectedWallet.textColorMode}
                showNameOnCard={selectedWallet.showNameOnCard}
                showLogoOnCard={selectedWallet.showLogoOnCard}
                cardImageUri={selectedMedia?.cardImageUri}
                logoImageUri={selectedMedia?.logoImageUri}
                computedLuminance={selectedMedia?.computedLuminance}
                cardLast4={selectedWallet.cardLast4}
                quickLogLabel={isId ? '+ Catat' : '+ Log'}
                onQuickLogPress={
                  activeRole !== 'viewer'
                    ? () =>
                        router.push({
                          pathname: '/quick-add/keypad',
                          params: { walletId: selectedWallet.id },
                        })
                    : undefined
                }
                onEditPress={
                  canManage
                    ? () =>
                        router.push({
                          pathname: '/wallets/edit',
                          params: { walletId: selectedWallet.id },
                        })
                    : undefined
                }
              />

              <View style={styles.monthlyCashflowRow}>
                <View
                  style={[
                    styles.cashflowBox,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderSubtle,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text style={[styles.cashflowLabel, { color: tokens.textSecondary }]}>
                    {copy.home.monthlyInflow}
                  </Text>
                  <Text style={[styles.cashflowVal, { color: tokens.income }]}>
                    {isBalanceVisible
                      ? `+${formatMoney(selectedInflowMinor, selectedWallet.currencyCode)}`
                      : DEFAULT_BALANCE_MASK}
                  </Text>
                </View>

                <View
                  style={[
                    styles.cashflowBox,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderSubtle,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text style={[styles.cashflowLabel, { color: tokens.textSecondary }]}>
                    {copy.home.monthlyOutflow}
                  </Text>
                  <Text style={[styles.cashflowVal, { color: tokens.expense }]}>
                    {isBalanceVisible
                      ? `-${formatMoney(selectedOutflowMinor, selectedWallet.currencyCode)}`
                      : DEFAULT_BALANCE_MASK}
                  </Text>
                </View>
              </View>

              <View style={styles.utilityPillRow}>
                {canManage ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void triggerHaptic('light');
                      setReconcileWalletId(selectedWallet.id);
                      setActualBalanceInput(String(selectedWallet.cachedBalanceMinor));
                    }}
                    style={[
                      styles.utilityBtn,
                      {
                        backgroundColor: tokens.surface,
                        borderColor: tokens.borderSubtle,
                        borderRadius: radii.full,
                      },
                    ]}
                  >
                    <Scale size={14} color={tokens.textPrimary} strokeWidth={2} />
                    <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                      {isId ? 'Sesuaikan Saldo' : 'Adjust Balance'}
                    </Text>
                  </Pressable>
                ) : null}

                {selectedWallet.type === 'e_money' && canScanEmoney ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      router.push({
                        pathname: '/wallets/scan-emoney',
                        params: { walletId: selectedWallet.id },
                      })
                    }
                    style={[
                      styles.utilityBtn,
                      {
                        backgroundColor: tokens.accent,
                        borderColor: tokens.accent,
                        borderRadius: radii.full,
                      },
                    ]}
                  >
                    <CreditCard size={14} color={tokens.onAccent} strokeWidth={2} />
                    <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                      {isId ? 'Pindai Kartu Ini' : 'Scan Card'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            <DockableWhiteSheet
              title={`${copy.home.walletActivity} ${selectedWallet.name}`}
              collapsedHint={
                selectedWalletTxs.length > 0
                  ? isId
                    ? `${selectedWalletTxs.length} aktivitas tercatat · ketuk untuk buka`
                    : `${selectedWalletTxs.length} activities · tap to expand`
                  : isId
                    ? 'Ketuk untuk buka aksi cepat & riwayat dompet'
                    : 'Tap to expand quick actions & activity'
              }
            >
              <View style={styles.fourActionRow}>
                {activeRole !== 'viewer' ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void triggerHaptic('medium');
                      router.push({
                        pathname: '/quick-add/keypad',
                        params: { walletId: selectedWallet.id },
                      });
                    }}
                    style={styles.circleActionItem}
                  >
                    <View style={[styles.circleActionBtn, { backgroundColor: tokens.accent }]}>
                      <Plus size={20} color={tokens.onAccent} strokeWidth={2.4} />
                    </View>
                    <Text style={[styles.circleActionLabel, { color: tokens.sheetTextPrimary }]}>
                      {copy.home.quickLog}
                    </Text>
                  </Pressable>
                ) : null}

                {activeRole !== 'viewer' ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void triggerHaptic('light');
                      router.push({
                        pathname: '/quick-add/keypad',
                        params: { mode: 'transfer', walletId: selectedWallet.id },
                      });
                    }}
                    style={styles.circleActionItem}
                  >
                    <View
                      style={[styles.circleActionBtn, { backgroundColor: tokens.sheetSurface }]}
                    >
                      <ArrowLeftRight size={19} color={tokens.sheetTextPrimary} strokeWidth={2} />
                    </View>
                    <Text style={[styles.circleActionLabel, { color: tokens.sheetTextPrimary }]}>
                      {copy.home.transferLabel}
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void triggerHaptic('light');
                    router.push('/planning');
                  }}
                  style={styles.circleActionItem}
                >
                  <View style={[styles.circleActionBtn, { backgroundColor: tokens.sheetSurface }]}>
                    <CalendarClock size={19} color={tokens.sheetTextPrimary} strokeWidth={2} />
                  </View>
                  <Text style={[styles.circleActionLabel, { color: tokens.sheetTextPrimary }]}>
                    {copy.home.recurringShortcut}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void triggerHaptic('light');
                    router.push('/reports');
                  }}
                  style={styles.circleActionItem}
                >
                  <View style={[styles.circleActionBtn, { backgroundColor: tokens.sheetSurface }]}>
                    <BarChart3 size={19} color={tokens.sheetTextPrimary} strokeWidth={2} />
                  </View>
                  <Text style={[styles.circleActionLabel, { color: tokens.sheetTextPrimary }]}>
                    {copy.home.analyticsShortcut}
                  </Text>
                </Pressable>
              </View>

              {selectedWalletTxs.length === 0 ? (
                <View
                  style={[
                    styles.sheetEmptyBox,
                    { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
                  ]}
                >
                  <Text style={[styles.sheetEmptyTitle, { color: tokens.sheetTextPrimary }]}>
                    {isId ? 'Belum ada aktivitas di dompet ini' : 'No activity for this wallet'}
                  </Text>
                  <Text style={[styles.sheetEmptyDesc, { color: tokens.sheetTextSecondary }]}>
                    {isId
                      ? 'Ketuk tombol + Catat di atas untuk menambah transaksi pada dompet ini.'
                      : 'Tap + Log above to record activity in this wallet.'}
                  </Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.sheetListCard,
                    { backgroundColor: tokens.sheetSurface, borderRadius: radii.md },
                  ]}
                >
                  {selectedWalletTxs.slice(0, 12).map((tx, idx) => {
                    const isTransfer = tx.type === 'transfer';
                    const isIncomingTransfer =
                      isTransfer && tx.counterpartyWalletId === selectedWallet.id;
                    const isIncome =
                      isIncomingTransfer ||
                      tx.type === 'income' ||
                      (tx.type === 'adjustment' && tx.adjustmentDirection !== 'out');
                    const sign = isIncome ? '+' : '-';
                    const amountColor = isTransfer
                      ? isIncomingTransfer
                        ? '#16A34A'
                        : tokens.sheetTextPrimary
                      : isIncome
                        ? '#16A34A'
                        : '#E11D48';
                    const catLabel = tx.categoryId
                      ? (categoryMap.get(tx.categoryId) ?? (isId ? 'Kategori' : 'Category'))
                      : isTransfer
                        ? 'Transfer'
                        : isId
                          ? 'Penyesuaian'
                          : 'Adjustment';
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
                          idx > 0
                            ? { borderTopColor: tokens.sheetBorder, borderTopWidth: 1 }
                            : null,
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
                            {formatDateTimeLabel(tx.occurredAt, locale, { includeYear: false })} ·{' '}
                            {translateCategoryLabel(catLabel, locale)}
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
            </DockableWhiteSheet>
          </>
        )}
      </ScrollView>

      <WhiteBottomSheet
        visible={Boolean(reconcileTarget)}
        onClose={() => setReconcileWalletId(null)}
        title={
          isId
            ? `Sesuaikan Saldo: ${reconcileTarget?.name ?? ''}`
            : `Adjust Balance: ${reconcileTarget?.name ?? ''}`
        }
        subtitle={
          isId
            ? 'Berapa saldo fisik atau rekening aktual saat ini?'
            : 'What is the current actual balance?'
        }
        snapPoints={['50%', '72%']}
        scrollable={false}
      >
        <View style={{ gap: spacing.md }}>
          <BottomSheetTextInput
            value={actualBalanceInput}
            onChangeText={setActualBalanceInput}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor="#787E78"
            style={[
              styles.sheetInput,
              {
                backgroundColor: tokens.sheetSurface,
                borderColor: tokens.sheetBorder,
                color: tokens.sheetTextPrimary,
                borderRadius: radii.sm,
              },
            ]}
          />
          {deltaPreview && reconcileTarget ? (
            <Text
              style={[
                styles.deltaText,
                { color: deltaPreview.deltaMinor >= 0 ? '#15803D' : '#BE123C' },
              ]}
            >
              {isId ? 'Penyesuaian: ' : 'Adjustment: '}
              {formatMoney(deltaPreview.deltaMinor, reconcileTarget.currencyCode, {
                showPlusSign: true,
              })}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleSaveReconcile()}
            style={[
              styles.sheetSaveBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.full },
            ]}
          >
            <Text style={[styles.sheetSaveText, { color: tokens.onAccent }]}>
              {copy.common.save}
            </Text>
          </Pressable>
        </View>
      </WhiteBottomSheet>

      <WhiteBottomSheet
        visible={showBreakdown}
        onClose={() => setShowBreakdown(false)}
        title={isId ? 'Rincian Saldo Tercatat' : 'Recorded Balance Breakdown'}
        subtitle={
          isId
            ? 'Pilih dompet yang dihitung ke dalam total saldo workspace.'
            : 'Choose which wallets count toward workspace total.'
        }
        snapPoints={['65%', '85%']}
      >
        <View style={{ gap: 8 }}>
          {typedWallets.map((w) => (
            <View
              key={w.id}
              style={[
                styles.breakdownRow,
                { backgroundColor: tokens.sheetSurface, borderRadius: radii.md, padding: 12 },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.walletName, { color: tokens.sheetTextPrimary }]}>
                  {w.name}
                </Text>
                <Text style={[styles.creditMeta, { color: tokens.sheetTextSecondary }]}>
                  {isBalanceVisible
                    ? formatMoney(w.cachedBalanceMinor, w.currencyCode)
                    : DEFAULT_BALANCE_MASK}
                </Text>
              </View>
              <Switch
                disabled={!canManage}
                value={w.includeInTotalBalance}
                onValueChange={(val) => void handleToggleInclude(w.id, val)}
              />
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowBreakdown(false)}
            style={[
              styles.sheetSaveBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.full, marginTop: 8 },
            ]}
          >
            <Text style={[styles.sheetSaveText, { color: tokens.onAccent }]}>
              {isId ? 'Selesai' : 'Done'}
            </Text>
          </Pressable>
        </View>
      </WhiteBottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md },
  headerSection: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    gap: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    minHeight: TOUCH_TARGET_MIN_PX,
  },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 22, letterSpacing: -0.4 },
  secondaryHeaderBtn: {
    minHeight: 40,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addBtn: {
    minHeight: 40,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  btnText: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  collapsibleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    minHeight: TOUCH_TARGET_MIN_PX,
  },
  collapsibleLeft: { flex: 1 },
  collapsibleRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  collapsibleLabel: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  rincianChip: { paddingHorizontal: 8, paddingVertical: 4 },
  expandedSummaryBox: {
    borderWidth: 1,
    padding: spacing.sm,
    gap: 6,
  },
  expandedSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  emoneyEmptyRow: { gap: 8, padding: 4 },
  smallPillBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  paddedBlock: { paddingHorizontal: spacing.md },
  walletChipRow: {
    paddingHorizontal: spacing.md,
    gap: 8,
  },
  walletTabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    borderWidth: 1,
    maxWidth: 160,
  },
  walletTabDot: {
    width: 8,
    height: 8,
    borderRadius: 9999,
  },
  walletTabText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    flexShrink: 1,
  },
  focusedCardWrap: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  monthlyCashflowRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  cashflowBox: {
    flex: 1,
    borderWidth: 1,
    padding: spacing.sm,
    gap: 4,
  },
  cashflowLabel: {
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 11,
  },
  cashflowVal: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  utilityPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  utilityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  whiteActivitySheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: spacing.md,
    paddingTop: 12,
    paddingBottom: spacing.lg,
    gap: spacing.md,
    minHeight: 280,
  },
  sheetDragHandle: {
    width: 36,
    height: 4,
    borderRadius: 9999,
    backgroundColor: '#D4D4D8',
    alignSelf: 'center',
  },
  sheetTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 17,
  },
  fourActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  circleActionItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  circleActionBtn: {
    width: 52,
    height: 52,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleActionLabel: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 12,
    textAlign: 'center',
  },
  sheetEmptyBox: {
    padding: spacing.lg,
    alignItems: 'center',
    gap: 6,
  },
  sheetEmptyTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 15,
    textAlign: 'center',
  },
  sheetEmptyDesc: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  sheetListCard: {
    overflow: 'hidden',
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
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 14,
  },
  txMeta: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 12,
  },
  txAmount: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  creditMeta: { fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  sheetInput: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
  deltaText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14 },
  sheetSaveBtn: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetSaveText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 15 },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  walletName: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14 },
});
