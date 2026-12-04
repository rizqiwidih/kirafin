import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import {
  aggregateExpenseSpend,
  type BudgetBucket,
  calculateAllocationBuckets,
  evaluateCategoryBudget,
  formatMoney,
  getLocalDateParts,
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
import { DockableWhiteSheet } from '../../src/components/DockableWhiteSheet';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { ScreenHeader } from '../../src/components/v2/Headers';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useAutoRulesQuery,
  useBudgetsQuery,
  useCategoriesQuery,
  useInvalidateWorkspace,
  useTransactionSplitsQuery,
  useTransactionsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';
import { canUseLedger } from '../../src/workspace/permissions';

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
    weekendShift: activeWs?.paydayWeekendShift ?? 'none',
  });

  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);
  const splitsQuery = useTransactionSplitsQuery(activeWorkspaceId);
  const budgetsQuery = useBudgetsQuery(activeWorkspaceId, cycleBounds.cycleKey);
  const rulesQuery = useAutoRulesQuery(activeWorkspaceId);

  const categories = categoriesQuery.data ?? [];
  const transactions = transactionsQuery.data ?? [];
  const splits = splitsQuery.data ?? [];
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
      getLocalDateParts(tx.occurredAt).isoDate >= cycleBounds.startDate &&
      getLocalDateParts(tx.occurredAt).isoDate <= cycleBounds.endDate,
  );

  const cycleTxIds = new Set(cycleTxs.map((tx) => tx.id));
  const spend = aggregateExpenseSpend({
    transactions: cycleTxs.map((tx) => ({
      id: tx.id,
      type: tx.type as TxType,
      categoryId: tx.categoryId,
      baseAmountMinor: tx.baseAmountMinor,
      deletedAt: tx.deletedAt,
    })),
    splits: splits.filter((split) => cycleTxIds.has(split.transactionId)),
    bucketByCategory: categoryBucketMap,
  });
  const incomeInputs = cycleTxs
    .filter((tx) => tx.type === 'income')
    .map((tx) => ({
      type: 'income' as TxType,
      baseAmountMinor: tx.baseAmountMinor,
      bucket: 'none' as BudgetBucket,
      deletedAt: tx.deletedAt,
    }));
  const allocationSummary = calculateAllocationBuckets([...incomeInputs, ...spend.expenseInputs]);

  const spentByCategory = spend.byCategory;
  const totalCycleExpenseMinor = spend.totalExpenseMinor;
  const totalBudgetLimitMinor = budgets.reduce((sum, b) => sum + b.limitMinor, 0);
  const totalUsedPct =
    totalBudgetLimitMinor > 0
      ? Math.min(100, Math.round((totalCycleExpenseMinor / totalBudgetLimitMinor) * 100))
      : 0;
  const remainingCycleBudgetMinor = Math.max(0, totalBudgetLimitMinor - totalCycleExpenseMinor);

  const budgetByCategory = new Map(budgets.map((b) => [b.categoryId, b]));
  const expenseCategories = categories.filter((c) => c.txKind === 'expense');
  const canEdit = canUseLedger(activeRole);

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
          { padding: spacing.md, paddingBottom: Math.max(380, insets.bottom + 340) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title={copy.home.budgetTab}
          right={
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
          }
        />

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
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {isId ? 'Pola Pengeluaran 50 / 30 / 20' : '50 / 30 / 20 Allocation'}
              </Text>
            </View>

            <View style={styles.bucketGrid}>
              {allocationSummary.buckets.map((row) => (
                <View
                  key={row.bucket}
                  style={[
                    styles.bucketCard,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderSubtle,
                      borderRadius: radii.card,
                      padding: spacing.md,
                    },
                  ]}
                >
                  <View style={styles.bucketHeader}>
                    <Text style={[styles.bucketLabel, { color: tokens.textPrimary }]}>
                      {BUCKET_LABELS[row.bucket][locale]} ({row.actualPct}% / {row.targetPct}%)
                    </Text>
                    <Text style={[styles.bucketAmount, { color: tokens.textSecondary }]}>
                      {formatMoney(row.actualMinor, currencyCode)}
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
                      borderRadius: radii.card,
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
                      {isId ? 'Terpakai' : 'Spent'}: {formatMoney(spentMinor, currencyCode)} /{' '}
                      {isId ? 'Batas' : 'Limit'}: {formatMoney(limitMinor, currencyCode)}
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
                        borderRadius: radii.card,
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
              placeholderTextColor={tokens.sheetTextSecondary}
              style={[
                styles.sheetInput,
                {
                  backgroundColor: tokens.sheetSurface,
                  borderColor: tokens.sheetBorder,
                  color: tokens.sheetTextPrimary,
                  borderRadius: radii.control,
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
              placeholderTextColor={tokens.sheetTextSecondary}
              style={[
                styles.sheetInput,
                {
                  backgroundColor: tokens.sheetSurface,
                  borderColor: tokens.sheetBorder,
                  color: tokens.sheetTextPrimary,
                  borderRadius: radii.control,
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
                        fontFamily: 'Sora_600SemiBold',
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

      <View style={[styles.floatingBudgetSheet, { bottom: Math.max(96, insets.bottom + 86) }]}>
        <DockableWhiteSheet title={isId ? 'Ringkasan Anggaran' : 'Budget Summary'}>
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
              {formatMoney(totalCycleExpenseMinor, currencyCode)}
            </Text>

            <Text style={[styles.cycleSub, { color: tokens.textSecondary }]}>
              {totalBudgetLimitMinor > 0
                ? isId
                  ? `Sisa anggaran siklus: ${formatMoney(remainingCycleBudgetMinor, currencyCode)} dari ${formatMoney(totalBudgetLimitMinor, currencyCode)}`
                  : `Remaining in cycle: ${formatMoney(remainingCycleBudgetMinor, currencyCode)} of ${formatMoney(totalBudgetLimitMinor, currencyCode)}`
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
        </DockableWhiteSheet>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 96 },
  floatingBudgetSheet: { position: 'absolute', left: 0, right: 0 },
  cycleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 4,
    minHeight: TOUCH_TARGET_MIN_PX,
    gap: 4,
  },
  cycleStepBtn: {
    width: TOUCH_TARGET_MIN_PX,
    height: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleBadgeText: {
    fontFamily: 'Sora_600SemiBold',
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
    fontFamily: 'Sora_500Medium',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  heroPctBadge: {
    fontFamily: 'Sora_700Bold',
    fontSize: 12,
  },
  heroValue: {
    fontFamily: 'Sora_700Bold',
    fontSize: 28,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  cycleSub: { fontFamily: 'Sora_400Regular', fontSize: 12, lineHeight: 17 },
  bucketGrid: { gap: spacing.sm },
  bucketCard: { borderWidth: 1, gap: spacing.xs },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: { fontFamily: 'Sora_700Bold', fontSize: 16 },
  bucketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  bucketLabel: { fontFamily: 'Sora_600SemiBold', fontSize: 14 },
  bucketAmount: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  barTrack: { height: 8, borderRadius: 9999, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 9999 },
  catCard: { borderWidth: 1, gap: 10 },
  statusText: { fontFamily: 'Sora_700Bold', fontSize: 12 },
  smallBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  btnText: { fontFamily: 'Sora_700Bold', fontSize: 12 },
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
    fontFamily: 'Sora_500Medium',
    fontSize: 15,
  },
  catChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: { minHeight: TOUCH_TARGET_MIN_PX, paddingHorizontal: 14, justifyContent: 'center' },
  saveBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: { fontFamily: 'Sora_700Bold', fontSize: 15 },
});
