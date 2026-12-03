import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import {
  computeReconciliationDelta,
  computeRecordedTotalBalanceMinor,
  DEFAULT_BALANCE_MASK,
  formatMoney,
  getUiCopy,
  organizeWalletsForDisplay,
  type WalletEntity,
  type WalletGroupEntity,
  type WalletTextColorMode,
  type WalletType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { ChevronDown, ChevronUp, CreditCard, Pencil, Plus, Scale } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { NestedCurrencyText } from '../../src/components/NestedCurrencyText';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { WalletCardPreview } from '../../src/components/WalletCardPreview';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useInvalidateWorkspace,
  useWalletGroupsQuery,
  useWalletLocalMediaQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, usePrivacyStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

export default function WalletsScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const copy = getUiCopy(locale);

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
            {wallet.dueDay ? ` · Jatuh tempo tgl ${wallet.dueDay}` : ''}
          </Text>
        ) : null}

        <View style={styles.cardActionsRow}>
          {canManage ? (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void triggerHaptic('light');
                  router.push({ pathname: '/wallets/edit', params: { walletId: wallet.id } });
                }}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Pencil size={13} color={tokens.textPrimary} strokeWidth={2} />
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Edit Kartu</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void triggerHaptic('light');
                  setReconcileWalletId(wallet.id);
                  setActualBalanceInput(String(wallet.cachedBalanceMinor));
                }}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderSubtle,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Scale size={13} color={tokens.textPrimary} strokeWidth={2} />
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Sesuaikan</Text>
              </Pressable>
            </>
          ) : null}
          {wallet.type === 'e_money' && canScanEmoney ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void triggerHaptic('light');
                router.push({ pathname: '/wallets/scan-emoney', params: { walletId: wallet.id } });
              }}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: tokens.accent,
                  borderColor: tokens.accent,
                  borderRadius: radii.full,
                },
              ]}
            >
              <CreditCard size={13} color={tokens.onAccent} strokeWidth={2} />
              <Text style={[styles.btnText, { color: tokens.onAccent }]}>Pindai NFC</Text>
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
          <Text style={[styles.title, { color: tokens.textPrimary }]}>Dompet &amp; Kartu</Text>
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
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderSubtle,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <CreditCard size={14} color={tokens.textPrimary} strokeWidth={2} />
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Pindai NFC</Text>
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
                <Text style={[styles.btnText, { color: tokens.onAccent }]}>Tambah</Text>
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
                borderRadius: radii.card,
              },
            ]}
          >
            <View style={styles.summaryTopRow}>
              <View style={{ gap: 2 }}>
                <Text style={[styles.summaryLabel, { color: tokens.textSecondary }]}>
                  {copy.home.recordedBalance}
                </Text>
                <NestedCurrencyText
                  amountMinor={recordedTotalMinor}
                  currencyCode="IDR"
                  visible={isBalanceVisible}
                  primarySize={24}
                  prefixSize={14}
                  tailSize={15}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void triggerHaptic('light');
                  setShowBreakdown(true);
                }}
                style={[
                  styles.breakdownBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderSubtle,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Rincian</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {walletsQuery.isLoading ? (
          <LoadingStateCard label={copy.common.loadingData} />
        ) : walletsQuery.error ? (
          <ErrorStateCard
            title="Gagal memuat daftar dompet"
            cause={
              walletsQuery.error instanceof Error
                ? walletsQuery.error.message
                : 'Kesalahan database lokal'
            }
            retryLabel={copy.common.retry}
            onRetry={() => void walletsQuery.refetch()}
          />
        ) : wallets.length === 0 ? (
          <EmptyStateCard
            title="Belum ada dompet"
            cause={
              activeRole === 'child'
                ? 'Minta Admin workspace untuk menugaskan dompet uang saku atau e-money.'
                : 'Tambahkan dompet pertama atau pindai kartu e-money NFC Anda.'
            }
            actionLabel={canManage ? 'Tambah Dompet' : undefined}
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
                    Kartu E-Money ({sections.emoneyCards.length})
                  </Text>
                  <Text style={[styles.creditMeta, { color: tokens.textSecondary }]}>
                    {isBalanceVisible
                      ? formatMoney(sections.emoneyTotalMinor, 'IDR')
                      : DEFAULT_BALANCE_MASK}
                  </Text>
                </View>
                {emoneyStackExpanded ? (
                  <ChevronUp size={18} color={tokens.accentText} strokeWidth={2.2} />
                ) : (
                  <ChevronDown size={18} color={tokens.accentText} strokeWidth={2.2} />
                )}
              </Pressable>

              {emoneyStackExpanded ? (
                sections.emoneyCards.length === 0 ? (
                  <View style={styles.emoneyEmptyRow}>
                    <Text style={[styles.creditMeta, { color: tokens.textSecondary }]}>
                      Belum ada kartu e-money terdaftar.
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
                            borderRadius: radii.full,
                            alignSelf: 'flex-start',
                          },
                        ]}
                      >
                        <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                          Tempel Kartu e-money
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
                  Tunai, Bank &amp; E-Wallet
                </Text>
                {sections.ungroupedLiquid.map(renderWalletItem)}
              </View>
            ) : null}

            {sections.creditAndPaylater.length > 0 ? (
              <View style={styles.sectionList}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  Kartu Kredit &amp; PayLater
                </Text>
                {sections.creditAndPaylater.map(renderWalletItem)}
              </View>
            ) : null}

            {sections.investmentWallets.length > 0 ? (
              <View style={styles.sectionList}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  Dompet Investasi
                </Text>
                {sections.investmentWallets.map(renderWalletItem)}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <WhiteBottomSheet
        visible={Boolean(reconcileTarget)}
        onClose={() => setReconcileWalletId(null)}
        title={`Sesuaikan Saldo: ${reconcileTarget?.name ?? ''}`}
        subtitle="Berapa saldo fisik atau rekening aktual saat ini?"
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
              Penyesuaian:{' '}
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
        title="Rincian Saldo Tercatat"
        subtitle="Pilih dompet yang dihitung ke dalam total saldo workspace."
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
            <Text style={[styles.sheetSaveText, { color: tokens.onAccent }]}>Selesai</Text>
          </Pressable>
        </View>
      </WhiteBottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 96 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 20, fontWeight: '700' },
  secondaryHeaderBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  btnText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 13, fontWeight: '700' },
  summaryCard: { borderWidth: 1, padding: spacing.md },
  summaryTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, fontWeight: '600' },
  breakdownBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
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
  sectionTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 15, fontWeight: '700' },
  walletCardBlock: { gap: 8 },
  walletName: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14, fontWeight: '600' },
  creditMeta: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12 },
  cardActionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: TOUCH_TARGET_GAP_MIN_PX },
  actionBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sheetInput: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  deltaText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sheetSaveBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  sheetSaveText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 15, fontWeight: '700' },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
});
