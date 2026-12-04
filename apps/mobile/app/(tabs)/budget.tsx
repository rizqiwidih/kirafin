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
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react-native';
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
  for (const tx of cycleTxs) {
    if (tx.type === 'expense' && tx.categoryId) {
      spentByCategory.set(
        tx.categoryId,
        (spentByCategory.get(tx.categoryId) ?? 0) + tx.baseAmountMinor,
      );
    }
  }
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
      >
        <Text
          style={{
            fontFamily: 'PlusJakartaSans_700Bold',
            fontSize: 22,
            letterSpacing: -0.4,
            color: tokens.textPrimary,
          }}
        >
          {copy.home.budgetTab}
        </Text>
        <View
          style={[
            styles.cycleCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Siklus sebelumnya"
            onPress={() => {
              void triggerHaptic('light');
              setCycleOffsetMonths((c) => c - 1);
            }}
            style={[
              styles.cycleBtn,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.full,
              },
            ]}
          >
            <ChevronLeft size={18} color={tokens.textPrimary} strokeWidth={2} />
          </Pressable>
          <View style={styles.cycleCenter}>
            <Text style={[styles.cycleTitle, { color: tokens.textPrimary }]}>
              {cycleBounds.startDate} s/d {cycleBounds.endDate}
            </Text>
            <Text style={[styles.cycleSub, { color: tokens.textSecondary }]}>
              Siklus {cycleBounds.cycleKey}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Siklus berikutnya"
            onPress={() => {
              void triggerHaptic('light');
              setCycleOffsetMonths((c) => c + 1);
            }}
            style={[
              styles.cycleBtn,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.full,
              },
            ]}
          >
            <ChevronRight size={18} color={tokens.textPrimary} strokeWidth={2} />
          </Pressable>
        </View>

        {budgetsQuery.isLoading || categoriesQuery.isLoading ? (
          <LoadingStateCard label={copy.common.loadingData} />
        ) : budgetsQuery.error ? (
          <ErrorStateCard
            title="Gagal memuat anggaran"
            cause={
              budgetsQuery.error instanceof Error
                ? budgetsQuery.error.message
                : 'Kesalahan database lokal'
            }
            retryLabel={copy.common.retry}
            onRetry={() => void budgetsQuery.refetch()}
          />
        ) : (
          <>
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
                Alokasi 50 / 30 / 20
              </Text>
              {allocationSummary.buckets.map((row) => (
                <View key={row.bucket} style={styles.bucketRow}>
                  <View style={styles.bucketHeader}>
                    <Text style={[styles.bucketLabel, { color: tokens.textPrimary }]}>
                      {row.bucket.toUpperCase()} ({row.actualPct}% / {row.targetPct}%)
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
                Anggaran Kategori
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
                evalResult.status === 'exceeded'
                  ? tokens.expense
                  : evalResult.status === 'warning'
                    ? tokens.warning
                    : tokens.income;
              const statusLabel =
                limitMinor === 0
                  ? 'Belum diatur'
                  : evalResult.status === 'exceeded'
                    ? `Lewat ${formatMoney(evalResult.overMinor, currencyCode)}`
                    : evalResult.status === 'warning'
                      ? `${evalResult.usedPct}% Hampir penuh`
                      : `${evalResult.usedPct}% Aman`;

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
                      {cat.name}
                    </Text>
                    <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
                  </View>
                  <View style={styles.bucketHeader}>
                    <Text style={[styles.cycleSub, { color: tokens.textSecondary }]}>
                      Terpakai:{' '}
                      {isBalanceVisible
                        ? formatMoney(spentMinor, currencyCode)
                        : DEFAULT_BALANCE_MASK}{' '}
                      / Batas:{' '}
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
                          setLimitInput(String(limitMinor));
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
                        <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                          Atur Batas
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })}

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                Aturan Kategori Otomatis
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
                  <Text style={[styles.btnText, { color: tokens.onAccent }]}>Tambah Aturan</Text>
                </Pressable>
              ) : null}
            </View>

            {rules.length === 0 ? (
              <EmptyStateCard
                title="Belum ada aturan otomatis"
                cause="Tambahkan kata kunci (misal: GRAB atau PLN) untuk mengelompokkan merchant secara otomatis."
              />
            ) : (
              rules.map((rule) => (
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
                    {categories.find((c) => c.id === rule.categoryId)?.name ?? 'Kategori'}
                  </Text>
                </View>
              ))
            )}
          </>
        )}

        <WhiteBottomSheet
          visible={Boolean(editingCategoryId)}
          onClose={() => setEditingCategoryId(null)}
          title={`Atur Batas Anggaran (${currencyCode})`}
          subtitle="Masukkan batas pengeluaran maksimal untuk siklus ini."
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
          title="Tambah Aturan Kata Kunci"
          subtitle="Cocokkan nama merchant atau catatan transaksi secara otomatis."
          snapPoints={['58%', '80%']}
        >
          <View style={{ gap: spacing.md }}>
            <BottomSheetTextInput
              value={rulePattern}
              onChangeText={setRulePattern}
              placeholder="Kata kunci (contoh: GRAB, PLN)"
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
                      {cat.name}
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
  cycleCard: { borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cycleBtn: {
    width: TOUCH_TARGET_MIN_PX,
    height: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cycleCenter: { flex: 1, alignItems: 'center' },
  cycleTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  cycleSub: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12 },
  card: { borderWidth: 1, gap: 12 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 16, fontWeight: '700' },
  bucketRow: { gap: 6 },
  bucketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  bucketLabel: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14, fontWeight: '600' },
  bucketAmount: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  barTrack: { height: 8, borderRadius: 9999, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 9999 },
  catCard: { borderWidth: 1, gap: 8 },
  statusText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 12, fontWeight: '700' },
  smallBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  btnText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 12, fontWeight: '700' },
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
  saveBtnText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 15, fontWeight: '700' },
});
