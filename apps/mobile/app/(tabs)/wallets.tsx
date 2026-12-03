import {
  computeReconciliationDelta,
  computeRecordedTotalBalanceMinor,
  DEFAULT_BALANCE_MASK,
  formatMoney,
  organizeWalletsForDisplay,
  type WalletEntity,
  type WalletGroupEntity,
  type WalletTextColorMode,
  type WalletType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { WalletCardPreview } from '../../src/components/WalletCardPreview';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useInvalidateWorkspace,
  useWalletGroupsQuery,
  useWalletLocalMediaQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePrivacyStore, useSessionStore } from '../../src/stores';

export default function WalletsScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const invalidate = useInvalidateWorkspace();

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const groupsQuery = useWalletGroupsQuery(activeWorkspaceId);
  const mediaQuery = useWalletLocalMediaQuery();

  const wallets = walletsQuery.data ?? [];
  const groups = groupsQuery.data ?? [];
  const mediaMap = mediaQuery.data ?? {};

  const [reconcileWalletId, setReconcileWalletId] = useState<string | null>(null);
  const [actualBalanceInput, setActualBalanceInput] = useState('');
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [emoneyStackExpanded, setEmoneyStackExpanded] = useState(true);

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
    mobileRepository.updateWalletWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId,
      includeInTotalBalance: nextVal,
    });
    await invalidate(activeWorkspaceId);
  }

  function renderWalletItem(wallet: WalletEntity) {
    const media = mediaMap[wallet.id];
    return (
      <View key={wallet.id} style={styles.walletCardBlock}>
        <WalletCardPreview
          name={wallet.name}
          type={wallet.type}
          currencyCode={wallet.currencyCode}
          balanceMinor={wallet.cachedBalanceMinor}
          isBalanceVisible={isBalanceVisible}
          colorToken={wallet.colorToken}
          iconKey={wallet.iconKey}
          textColorMode={wallet.textColorMode}
          showNameOnCard={wallet.showNameOnCard}
          showLogoOnCard={wallet.showLogoOnCard}
          cardImageUri={media?.cardImageUri}
          logoImageUri={media?.logoImageUri}
          computedLuminance={media?.computedLuminance}
          cardLast4={wallet.cardLast4}
          onQuickLogPress={
            activeRole !== 'viewer' ? () => router.push('/quick-add/keypad') : undefined
          }
        />

        {(wallet.type === 'credit_card' || wallet.type === 'paylater') &&
        wallet.creditLimitMinor ? (
          <Text style={[styles.creditMeta, { color: tokens.textSecondary }]}>
            Limit:{' '}
            {isBalanceVisible
              ? formatMoney(wallet.creditLimitMinor, wallet.currencyCode)
              : DEFAULT_BALANCE_MASK}
            {wallet.dueDay ? ` · Due day ${wallet.dueDay}` : ''}
          </Text>
        ) : null}

        <View style={styles.cardActionsRow}>
          {canManage ? (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({ pathname: '/wallets/edit', params: { walletId: wallet.id } })
                }
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Edit Card</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setReconcileWalletId(wallet.id);
                  setActualBalanceInput(String(wallet.cachedBalanceMinor));
                }}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Adjust Balance</Text>
              </Pressable>
            </>
          ) : null}
          {wallet.type === 'e_money' && canScanEmoney ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: '/wallets/scan-emoney', params: { walletId: wallet.id } })
              }
              style={[
                styles.actionBtn,
                {
                  backgroundColor: tokens.accent,
                  borderColor: tokens.accent,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Text style={[styles.btnText, { color: tokens.onAccent }]}>Scan NFC</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: tokens.bg }]}>
      <ScrollView contentContainerStyle={[styles.content, { padding: spacing.md }]}>
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>Workspace Wallets</Text>
          <View style={styles.headerButtons}>
            {canScanEmoney ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/wallets/scan-emoney')}
                style={[
                  styles.secondaryHeaderBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Scan E-Money</Text>
              </Pressable>
            ) : null}
            {canManage ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/wallets/add')}
                style={[styles.addBtn, { backgroundColor: tokens.accent, borderRadius: radii.sm }]}
              >
                <Text style={[styles.btnText, { color: tokens.onAccent }]}>+ Add</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {activeRole !== 'child' ? (
          <View
            style={[
              styles.summaryCard,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.md,
              },
            ]}
          >
            <View style={styles.summaryTopRow}>
              <View>
                <Text style={[styles.summaryLabel, { color: tokens.textSecondary }]}>
                  Recorded Balance Total
                </Text>
                <Text style={[styles.summaryAmount, { color: tokens.textPrimary }]}>
                  {isBalanceVisible ? formatMoney(recordedTotalMinor, 'IDR') : DEFAULT_BALANCE_MASK}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowBreakdown(true)}
                style={[
                  styles.breakdownBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Breakdown</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {walletsQuery.isLoading ? (
          <LoadingStateCard label="Loading wallets" />
        ) : walletsQuery.error ? (
          <ErrorStateCard
            title="Could not load wallets"
            cause={
              walletsQuery.error instanceof Error
                ? walletsQuery.error.message
                : 'Database query failed'
            }
            onRetry={() => void walletsQuery.refetch()}
          />
        ) : wallets.length === 0 ? (
          <EmptyStateCard
            title="No wallets visible"
            cause={
              activeRole === 'child'
                ? 'Ask your workspace admin to assign an allowance wallet or e-money card.'
                : 'Create your first wallet or scan an NFC e-money card to start tracking.'
            }
            actionLabel={canManage ? 'Add Wallet' : undefined}
            onAction={canManage ? () => router.push('/wallets/add') : undefined}
          />
        ) : (
          <>
            <View
              style={[
                styles.emoneyStackCard,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => setEmoneyStackExpanded((prev) => !prev)}
                style={styles.emoneyHeader}
              >
                <View>
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    E-Money Cards ({sections.emoneyCards.length})
                  </Text>
                  <Text style={[styles.creditMeta, { color: tokens.textSecondary }]}>
                    {isBalanceVisible
                      ? formatMoney(sections.emoneyTotalMinor, 'IDR')
                      : DEFAULT_BALANCE_MASK}
                  </Text>
                </View>
                <Text style={[styles.btnText, { color: tokens.accentText }]}>
                  {emoneyStackExpanded ? 'Collapse' : 'Expand'}
                </Text>
              </Pressable>
              {emoneyStackExpanded ? (
                sections.emoneyCards.length === 0 ? (
                  <View style={styles.emoneyEmptyRow}>
                    <Text style={[styles.creditMeta, { color: tokens.textSecondary }]}>
                      No contactless e-money cards added yet.
                    </Text>
                    {canScanEmoney ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => router.push('/wallets/scan-emoney')}
                        style={[
                          styles.actionBtn,
                          {
                            backgroundColor: tokens.accent,
                            borderColor: tokens.accent,
                            borderRadius: radii.sm,
                          },
                        ]}
                      >
                        <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                          Tap E-Money Card Now
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.sectionList}>
                    {sections.emoneyCards.map(renderWalletItem)}
                  </View>
                )
              ) : null}
            </View>

            {sections.groupedSections.map((section) => (
              <View key={section.group.id} style={styles.sectionList}>
                <View style={styles.groupHeaderRow}>
                  <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                    {section.group.name}
                  </Text>
                  <Text style={[styles.creditMeta, { color: tokens.textSecondary }]}>
                    {isBalanceVisible
                      ? formatMoney(section.totalMinor, 'IDR')
                      : DEFAULT_BALANCE_MASK}
                  </Text>
                </View>
                {section.wallets.map(renderWalletItem)}
              </View>
            ))}

            {sections.ungroupedLiquid.length > 0 ? (
              <View style={styles.sectionList}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  Cash, Bank &amp; E-Wallets
                </Text>
                {sections.ungroupedLiquid.map(renderWalletItem)}
              </View>
            ) : null}

            {sections.creditAndPaylater.length > 0 ? (
              <View style={styles.sectionList}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  Credit Cards &amp; PayLater
                </Text>
                {sections.creditAndPaylater.map(renderWalletItem)}
              </View>
            ) : null}

            {sections.investmentWallets.length > 0 ? (
              <View style={styles.sectionList}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  Investment Wallets
                </Text>
                {sections.investmentWallets.map(renderWalletItem)}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <Modal
        visible={Boolean(reconcileTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setReconcileWalletId(null)}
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
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
              Adjust Balance: {reconcileTarget?.name}
            </Text>
            <Text style={[styles.label, { color: tokens.textSecondary }]}>
              What is the actual balance right now?
            </Text>
            <TextInput
              value={actualBalanceInput}
              onChangeText={setActualBalanceInput}
              keyboardType="numeric"
              style={[
                styles.input,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                  borderRadius: radii.sm,
                },
              ]}
            />
            {deltaPreview && reconcileTarget ? (
              <Text
                style={[
                  styles.deltaText,
                  { color: deltaPreview.deltaMinor >= 0 ? tokens.income : tokens.expense },
                ]}
              >
                Adjustment:{' '}
                {formatMoney(deltaPreview.deltaMinor, reconcileTarget.currencyCode, {
                  showPlusSign: true,
                })}
              </Text>
            ) : null}
            <View style={styles.modalRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setReconcileWalletId(null)}
                style={[
                  styles.modalBtn,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleSaveReconcile()}
                style={[
                  styles.modalBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.sm },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.onAccent }]}>Save Adjustment</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showBreakdown}
        transparent
        animationType="fade"
        onRequestClose={() => setShowBreakdown(false)}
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
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
              Recorded Balance Breakdown
            </Text>
            <Text style={[styles.label, { color: tokens.textSecondary }]}>
              Choose which wallets are summed into the workspace recorded total balance.
            </Text>
            <ScrollView style={{ maxHeight: 300 }}>
              {typedWallets.map((w) => (
                <View key={w.id} style={styles.breakdownRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.walletName, { color: tokens.textPrimary }]}>{w.name}</Text>
                    <Text style={[styles.creditMeta, { color: tokens.textSecondary }]}>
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
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowBreakdown(false)}
              style={[styles.modalBtn, { backgroundColor: tokens.accent, borderRadius: radii.sm }]}
            >
              <Text style={[styles.btnText, { color: tokens.onAccent }]}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 48 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 20, fontWeight: '700' },
  secondaryHeaderBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  addBtn: { minHeight: TOUCH_TARGET_MIN_PX, paddingHorizontal: 14, justifyContent: 'center' },
  btnText: { fontSize: 13, fontWeight: '600' },
  summaryCard: { borderWidth: 1, padding: spacing.md },
  summaryTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontSize: 12, fontWeight: '600' },
  summaryAmount: { fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'], marginTop: 2 },
  breakdownBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  emoneyStackCard: { borderWidth: 1, padding: spacing.md, gap: spacing.sm },
  emoneyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: TOUCH_TARGET_MIN_PX,
  },
  emoneyEmptyRow: { gap: spacing.sm },
  sectionList: { gap: spacing.sm },
  groupHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  walletCardBlock: { gap: 8 },
  walletName: { fontSize: 15, fontWeight: '600' },
  creditMeta: { fontSize: 12 },
  cardActionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: TOUCH_TARGET_GAP_MIN_PX },
  actionBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalCard: { borderWidth: 1, gap: 12 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  label: { fontSize: 13 },
  input: { minHeight: TOUCH_TARGET_MIN_PX, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  deltaText: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  modalRow: { flexDirection: 'row', gap: TOUCH_TARGET_GAP_MIN_PX },
  modalBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    gap: 12,
  },
});
