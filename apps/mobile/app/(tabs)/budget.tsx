import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import {
  type BudgetBucket,
  calculateAllocationBuckets,
  DEFAULT_BALANCE_MASK,
  evaluateCategoryBudget,
  formatMoney,
  getPaydayCycleBounds,
  getUiCopy,
  type TxType,
  translateCategoryLabel,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { ChevronLeft, ChevronRight, Plus, SlidersHorizontal } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useAutoRulesQuery,
  useBudgetsQuery,
  useCategoriesQuery,
  useInvalidateWorkspace,
  useTransactionsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, usePrivacyStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

const BUCKET_LABELS: Record<BudgetBucket, { readonly id: string; readonly en: string }> = {
  needs: { id: 'Kebutuhan', en: 'Needs' },
  wants: { id: 'Keinginan', en: 'Wants' },
  savings: { id: 'Tabungan', en: 'Savings' },
  none: { id: 'Lainnya', en: 'Other' },
};

export default function BudgetScreen() {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const workspaces = useSessionStore((s) => s.workspaces);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const invalidate = useInvalidateWorkspace();
  const copy = getUiCopy(locale);
  const isId = locale === 'id';

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const currencyCode = activeWs?.baseCurrency ?? 'IDR';

  const [cycleOffsetMonths, setCycleOffsetMonths] = useState(0);
  const refDate = new Date();
  refDate.setUTCMonth(refDate.getUTCMonth() + cycleOffsetMonths);
  const cycleBounds = getPaydayCycleBounds({
    referenceIsoUtc: refDate.toISOString(),
    paydayDay: activeWs?.paydayDay ?? 1,
  });

  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);
  const budgetsQuery = useBudgetsQuery(activeWorkspaceId, cycleBounds.cycleKey);
  const rulesQuery = useAutoRulesQuery(activeWorkspaceId);

  const categories = categoriesQuery.data ?? [];
  const transactions = transactionsQuery.data ?? [];
  const budgets = budgetsQuery.data ?? [];
  const rules = rulesQuery.data ?? [];

  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [limitInput, setLimitInput] = useState('');
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [rulePattern, setRulePattern] = useState('');
  const [ruleCategoryId, setRuleCategoryId] = useState('');

  const categoryBucketMap = new Map(categories.map((c) => [c.id, c.budgetBucket as BudgetBucket]));
  const cycleTxs = transactions.filter(
    (tx) =>
      tx.occurredAt.slice(0, 10) >= cycleBounds.startDate &&
      tx.occurredAt.slice(0, 10) <= cycleBounds.endDate,
  );

  const allocationSummary = calculateAllocationBuckets(
    cycleTxs.map((tx) => ({
      type: tx.type as TxType,
      baseAmountMinor: tx.baseAmountMinor,
      bucket: tx.categoryId ? (categoryBucketMap.get(tx.categoryId) ?? 'wants') : 'none',
      deletedAt: tx.deletedAt,
    })),
  );

  const spentByCategory = new Map<string, number>();
  let totalCycleExpenseMinor = 0;
  for (const tx of cycleTxs) {
    if (tx.type === 'expense') {
      totalCycleExpenseMinor += tx.baseAmountMinor;
      if (tx.categoryId) {
        spentByCategory.set(
          tx.categoryId,
          (spentByCategory.get(tx.categoryId) ?? 0) + tx.baseAmountMinor,
        );
      }
    }
  }
  const totalBudgetLimitMinor = budgets.reduce((sum, b) => sum + b.limitMinor, 0);
  const totalUsedPct =
    totalBudgetLimitMinor > 0
      ? Math.min(100, Math.round((totalCycleExpenseMinor / totalBudgetLimitMinor) * 100))
      : 0;
  const remainingCycleBudgetMinor = Math.max(0, totalBudgetLimitMinor - totalCycleExpenseMinor);

  const budgetByCategory = new Map(budgets.map((b) => [b.categoryId, b]));
  const expenseCategories = categories.filter((c) => c.txKind === 'expense');
  const canEdit = activeRole === 'admin' || activeRole === 'co_admin';

  async function handleSaveBudgetLimit() {
    if (!activeWorkspaceId || !editingCategoryId) return;
    void triggerHaptic('success');
    const limitMinor = Number.parseInt(limitInput.replace(/\D/g, ''), 10) || 0;
    mobileRepository.upsertBudgetWithOutbox({
      workspaceId: activeWorkspaceId,
      categoryId: editingCategoryId,
      cycleKey: cycleBounds.cycleKey,
      limitMinor,
    });
    setEditingCategoryId(null);
    setLimitInput('');
    await invalidate(activeWorkspaceId);
  }

  async function handleSaveRule() {
    if (!activeWorkspaceId || !rulePattern.trim()) return;
    const targetCategoryId = ruleCategoryId || expenseCategories[0]?.id;
    if (!targetCategoryId) return;
    void triggerHaptic('success');
    mobileRepository.upsertAutoCategoryRuleWithOutbox({
      workspaceId: activeWorkspaceId,
      pattern: rulePattern.trim(),
      matchType: 'contains',
      categoryId: targetCategoryId,
    });
    setShowRuleModal(false);
    setRulePattern('');
    await invalidate(activeWorkspaceId);
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: tokens.bg }]}>
      <ScrollView
        style={[styles.container, { backgroundColor: tokens.bg }]}
        contentContainerStyle={[
          styles.content,
          { padding: spacing.md, paddingBottom: Math.max(108, insets.bottom + 94) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>{copy.home.budgetTab}</Text>
          <View
            style={[
              styles.cycleBadge,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.full,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isId ? 'Siklus sebelumnya' : 'Previous cycle'}
              onPress={() => {
                void triggerHaptic('light');
                setCycleOffsetMonths((c) => c - 1);
              }}
              style={styles.cycleStepBtn}
            >
              <ChevronLeft size={16} color={tokens.textPrimary} strokeWidth={2.2} />
            </Pressable>
            <Text style={[styles.cycleBadgeText, { color: tokens.textPrimary }]}>
              {cycleBounds.cycleKey}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isId ? 'Siklus berikutnya' : 'Next cycle'}
              onPress={() => {
                void triggerHaptic('light');
                setCycleOffsetMonths((c) => c + 1);
              }}
              style={styles.cycleStepBtn}
            >
              <ChevronRight size={16} color={tokens.textPrimary} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>

        {budgetsQuery.isLoading || categoriesQuery.isLoading ? (
          <LoadingStateCard label={copy.common.loadingData} />
        ) : budgetsQuery.error ? (
          <ErrorStateCard
            title={isId ? 'Gagal memuat anggaran' : 'Failed to load budgets'}
            cause={
              budgetsQuery.error instanceof Error
                ? budgetsQuery.error.message
                : isId
                  ? 'Kesalahan database lokal'
                  : 'Local database error'
            }
            retryLabel={copy.common.retry}
            onRetry={() => void budgetsQuery.refetch()}
          />
        ) : (
          <>
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: tokens.surface,
                  borderColor:
                    totalBudgetLimitMinor > 0 && totalCycleExpenseMinor > totalBudgetLimitMinor
                      ? tokens.expense
                      : tokens.borderSubtle,
                  borderRadius: radii.card,
                },
              ]}
            >
              <View style={styles.bucketHeader}>
                <Text style={[styles.heroEyebrow, { color: tokens.textSecondary }]}>
                  {cycleBounds.startDate} · {cycleBounds.endDate}
                </Text>
                <Text style={[styles.heroPctBadge, { color: tokens.accentText }]}>
                  {totalBudgetLimitMinor > 0
                    ? `${totalUsedPct}% ${isId ? 'terpakai' : 'used'}`
                    : isId
                      ? 'Belum ada batas'
                      : 'No limit set'}
                </Text>
              </View>

              <Text style={[styles.heroValue, { color: tokens.textPrimary }]}>
                {isBalanceVisible
                  ? formatMoney(totalCycleExpenseMinor, currencyCode)
                  : DEFAULT_BALANCE_MASK}
              </Text>

              <Text style={[styles.cycleSub, { color: tokens.textSecondary }]}>
                {totalBudgetLimitMinor > 0
                  ? isId
                    ? `Sisa anggaran siklus: ${isBalanceVisible ? formatMoney(remainingCycleBudgetMinor, currencyCode) : DEFAULT_BALANCE_MASK} dari ${isBalanceVisible ? formatMoney(totalBudgetLimitMinor, currencyCode) : DEFAULT_BALANCE_MASK}`
                    : `Remaining in cycle: ${isBalanceVisible ? formatMoney(remainingCycleBudgetMinor, currencyCode) : DEFAULT_BALANCE_MASK} of ${isBalanceVisible ? formatMoney(totalBudgetLimitMinor, currencyCode) : DEFAULT_BALANCE_MASK}`
                  : isId
                    ? 'Ketuk Atur Batas pada kategori di bawah untuk mulai mengontrol anggaran.'
                    : 'Tap Set Limit on any category below to start tracking your cycle budget.'}
              </Text>

              <View style={[styles.barTrack, { backgroundColor: tokens.surfaceElevated }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${totalBudgetLimitMinor > 0 ? totalUsedPct : 0}%`,
                      backgroundColor:
                        totalBudgetLimitMinor > 0 && totalCycleExpenseMinor > totalBudgetLimitMinor
                          ? tokens.expense
                          : tokens.accent,
                    },
                  ]}
                />
              </View>
            </View>

            <View
              style={[
                styles.card,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderSubtle,
                  borderRadius: radii.card,
                  padding: spacing.md,
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {isId ? 'Pola Pengeluaran 50 / 30 / 20' : '50 / 30 / 20 Allocation'}
              </Text>
              {allocationSummary.buckets.map((row) => (
                <View key={row.bucket} style={styles.bucketRow}>
                  <View style={styles.bucketHeader}>
                    <Text style={[styles.bucketLabel, { color: tokens.textPrimary }]}>
                      {BUCKET_LABELS[row.bucket][locale]} ({row.actualPct}% / {row.targetPct}%)
                    </Text>
                    <Text style={[styles.bucketAmount, { color: tokens.textSecondary }]}>
                      {isBalanceVisible
                        ? formatMoney(row.actualMinor, currencyCode)
                        : DEFAULT_BALANCE_MASK}
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: tokens.surfaceElevated }]}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, row.actualPct)}%`,
                          backgroundColor:
                            row.actualPct > row.targetPct ? tokens.warning : tokens.accent,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {isId ? 'Anggaran Kategori' : 'Category Budgets'}
              </Text>
            </View>

            {expenseCategories.map((cat) => {
              const budget = budgetByCategory.get(cat.id);
              const spentMinor = spentByCategory.get(cat.id) ?? 0;
              const limitMinor = budget?.limitMinor ?? 0;
              const evalResult = evaluateCategoryBudget({
                categoryId: cat.id,
                limitMinor,
                spentMinor,
                alertThresholdPct: budget?.alertThresholdPct ?? 80,
              });
              const statusColor =
                limitMinor === 0
                  ? tokens.textSecondary
                  : evalResult.status === 'exceeded'
                    ? tokens.expense
                    : evalResult.status === 'warning'
                      ? tokens.warning
                      : tokens.income;
              const statusLabel =
                limitMinor === 0
                  ? isId
                    ? 'Belum diatur'
                    : 'Not set'
                  : evalResult.status === 'exceeded'
                    ? `${isId ? 'Lewat' : 'Over'} ${formatMoney(evalResult.overMinor, currencyCode)}`
                    : evalResult.status === 'warning'
                      ? `${evalResult.usedPct}% ${isId ? 'Hampir penuh' : 'Near limit'}`
                      : `${evalResult.usedPct}% ${isId ? 'Aman' : 'On track'}`;

              return (
                <View
                  key={cat.id}
                  style={[
                    styles.catCard,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderSubtle,
                      borderRadius: radii.md,
                      padding: spacing.md,
                    },
                  ]}
                >
                  <View style={styles.bucketHeader}>
                    <Text style={[styles.bucketLabel, { color: tokens.textPrimary }]}>
                      {translateCategoryLabel(cat.name, locale)}
                    </Text>
                    <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
                  </View>
                  {limitMinor > 0 ? (
                    <View style={[styles.barTrack, { backgroundColor: tokens.surfaceElevated }]}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${Math.min(100, evalResult.usedPct)}%`,
                            backgroundColor: statusColor,
                          },
                        ]}
                      />
                    </View>
                  ) : null}
                  <View style={styles.bucketHeader}>
                    <Text style={[styles.cycleSub, { color: tokens.textSecondary }]}>
                      {isId ? 'Terpakai' : 'Spent'}:{' '}
                      {isBalanceVisible
                        ? formatMoney(spentMinor, currencyCode)
                        : DEFAULT_BALANCE_MASK}{' '}
                      / {isId ? 'Batas' : 'Limit'}:{' '}
                      {isBalanceVisible
                        ? formatMoney(limitMinor, currencyCode)
                        : DEFAULT_BALANCE_MASK}
                    </Text>
                    {canEdit ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          void triggerHaptic('light');
                          setEditingCategoryId(cat.id);
                          setLimitInput(limitMinor > 0 ? String(limitMinor) : '');
                        }}
                        style={[
                          styles.smallBtn,
                          {
                            backgroundColor: tokens.surfaceElevated,
                            borderColor: tokens.borderSubtle,
                            borderRadius: radii.full,
                          },
                        ]}
                      >
                        <SlidersHorizontal size={12} color={tokens.textPrimary} strokeWidth={2} />
                        <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                          {isId ? 'Atur Batas' : 'Set Limit'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })}

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {isId ? 'Aturan Kategori Otomatis' : 'Auto-Category Rules'}
              </Text>
              {canEdit ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void triggerHaptic('light');
                    setRuleCategoryId(expenseCategories[0]?.id ?? '');
                    setShowRuleModal(true);
                  }}
                  style={[
                    styles.smallBtn,
                    {
                      backgroundColor: tokens.accent,
                      borderColor: tokens.accent,
                      borderRadius: radii.full,
                    },
                  ]}
                >
                  <Plus size={14} color={tokens.onAccent} strokeWidth={2.4} />
                  <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                    {isId ? 'Tambah Aturan' : 'Add Rule'}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {rules.length === 0 ? (
              <EmptyStateCard
                title={isId ? 'Belum ada aturan kata kunci' : 'No auto-category rules yet'}
                cause={
                  isId
                    ? 'Tambahkan kata kunci (misal: GRAB atau PLN) agar transaksi otomatis masuk ke kategori tepat.'
                    : 'Add merchant keywords (such as GRAB or PLN) to classify entries automatically.'
                }
              />
            ) : (
              rules.map((rule) => {
                const matchedCat = categories.find((c) => c.id === rule.categoryId);
                return (
                  <View
                    key={rule.id}
                    style={[
                      styles.ruleRow,
                      {
                        backgroundColor: tokens.surface,
                        borderColor: tokens.borderSubtle,
                        borderRadius: radii.md,
                        padding: spacing.md,
                      },
                    ]}
                  >
                    <Text style={[styles.bucketLabel, { color: tokens.textPrimary }]}>
                      "{rule.pattern}" ({rule.matchType})
                    </Text>
                    <Text style={[styles.cycleSub, { color: tokens.accentText }]}>
                      {matchedCat
                        ? translateCategoryLabel(matchedCat.name, locale)
                        : isId
                          ? 'Kategori'
                          : 'Category'}
                    </Text>
                  </View>
                );
              })
            )}
          </>
        )}

        <WhiteBottomSheet
          visible={Boolean(editingCategoryId)}
          onClose={() => setEditingCategoryId(null)}
          title={
            isId ? `Atur Batas Anggaran (${currencyCode})` : `Set Budget Limit (${currencyCode})`
          }
          subtitle={
            isId
              ? 'Masukkan batas pengeluaran maksimal untuk siklus ini.'
              : 'Enter the maximum spend limit for this cycle.'
          }
          snapPoints={['44%', '62%']}
          scrollable={false}
        >
          <View style={{ gap: spacing.md }}>
            <BottomSheetTextInput
              value={limitInput}
              onChangeText={setLimitInput}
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
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleSaveBudgetLimit()}
              style={[styles.saveBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
            >
              <Text style={[styles.saveBtnText, { color: tokens.onAccent }]}>
                {copy.common.save}
              </Text>
            </Pressable>
          </View>
        </WhiteBottomSheet>

        <WhiteBottomSheet
          visible={showRuleModal}
          onClose={() => setShowRuleModal(false)}
          title={isId ? 'Tambah Aturan Kata Kunci' : 'Add Keyword Rule'}
          subtitle={
            isId
              ? 'Cocokkan nama merchant atau catatan transaksi secara otomatis.'
              : 'Automatically match merchant names or notes to a category.'
          }
          snapPoints={['58%', '80%']}
        >
          <View style={{ gap: spacing.md }}>
            <BottomSheetTextInput
              value={rulePattern}
              onChangeText={setRulePattern}
              placeholder={
                isId ? 'Kata kunci (contoh: GRAB, PLN)' : 'Keyword (example: GRAB, UBER)'
              }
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
            <View style={styles.catChipsWrap}>
              {expenseCategories.map((cat) => {
                const selected = (ruleCategoryId || expenseCategories[0]?.id) === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    accessibilityRole="button"
                    onPress={() => setRuleCategoryId(cat.id)}
                    style={[
                      styles.catChip,
                      {
                        backgroundColor: selected ? tokens.accent : tokens.sheetSurface,
                        borderRadius: radii.full,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? tokens.onAccent : tokens.sheetTextPrimary,
                        fontFamily: 'PlusJakartaSans_600SemiBold',
                        fontSize: 12,
                      }}
                    >
                      {translateCategoryLabel(cat.name, locale)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleSaveRule()}
              style={[styles.saveBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
            >
              <Text style={[styles.saveBtnText, { color: tokens.onAccent }]}>
                {copy.common.save}
              </Text>
            </Pressable>
          </View>
        </WhiteBottomSheet>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 96 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 24,
    letterSpacing: -0.5,
  },
  cycleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 4,
    minHeight: TOUCH_TARGET_MIN_PX,
    gap: 4,
  },
  cycleStepBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleBadgeText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    paddingHorizontal: 4,
  },
  heroCard: {
    borderWidth: 1,
    padding: spacing.md,
    gap: 10,
  },
  heroEyebrow: {
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  heroPctBadge: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 12,
  },
  heroValue: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 28,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  cycleSub: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 17 },
  card: { borderWidth: 1, gap: 12 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 16 },
  bucketRow: { gap: 6 },
  bucketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  bucketLabel: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14 },
  bucketAmount: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  barTrack: { height: 8, borderRadius: 9999, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 9999 },
  catCard: { borderWidth: 1, gap: 10 },
  statusText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 12 },
  smallBtn: {
    minHeight: TOUCH_TARGET_MIN_PX - 4,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  btnText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 12 },
  ruleRow: {
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetInput: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 15,
  },
  catChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: { minHeight: 38, paddingHorizontal: 14, justifyContent: 'center' },
  saveBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 15 },
});
