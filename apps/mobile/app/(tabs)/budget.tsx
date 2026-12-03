import {
  type BudgetBucket,
  calculateAllocationBuckets,
  DEFAULT_BALANCE_MASK,
  evaluateCategoryBudget,
  formatMoney,
  getPaydayCycleBounds,
  type TxType,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useAutoRulesQuery,
  useBudgetsQuery,
  useCategoriesQuery,
  useInvalidateWorkspace,
  useTransactionsQuery,
} from '../../src/hooks/useLedgerData';
import { usePrivacyStore, useSessionStore } from '../../src/stores';

export default function BudgetScreen() {
  const { tokens } = useAppTheme();
  const workspaces = useSessionStore((s) => s.workspaces);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const isBalanceVisible = usePrivacyStore((s) => s.isBalanceVisible);
  const invalidate = useInvalidateWorkspace();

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
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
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
          accessibilityLabel="Previous cycle"
          onPress={() => setCycleOffsetMonths((c) => c - 1)}
          style={[
            styles.cycleBtn,
            {
              backgroundColor: tokens.surfaceElevated,
              borderColor: tokens.borderControl,
              borderRadius: radii.sm,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Prev</Text>
        </Pressable>
        <View style={styles.cycleCenter}>
          <Text style={[styles.cycleTitle, { color: tokens.textPrimary }]}>
            {cycleBounds.startDate} to {cycleBounds.endDate}
          </Text>
          <Text style={[styles.cycleSub, { color: tokens.textSecondary }]}>
            Cycle {cycleBounds.cycleKey}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next cycle"
          onPress={() => setCycleOffsetMonths((c) => c + 1)}
          style={[
            styles.cycleBtn,
            {
              backgroundColor: tokens.surfaceElevated,
              borderColor: tokens.borderControl,
              borderRadius: radii.sm,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Next</Text>
        </Pressable>
      </View>

      {budgetsQuery.isLoading || categoriesQuery.isLoading ? (
        <LoadingStateCard label="Loading cycle budgets" />
      ) : budgetsQuery.error ? (
        <ErrorStateCard
          title="Unable to load budgets"
          cause={
            budgetsQuery.error instanceof Error
              ? budgetsQuery.error.message
              : 'Database error occurred'
          }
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
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              50 / 30 / 20 Allocation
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
                          row.actualPct > row.targetPct ? tokens.warning : tokens.income,
                      },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              Category Budgets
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
                ? 'No limit set'
                : evalResult.status === 'exceeded'
                  ? `Over by ${formatMoney(evalResult.overMinor, currencyCode)}`
                  : evalResult.status === 'warning'
                    ? `${evalResult.usedPct}% Warning`
                    : `${evalResult.usedPct}% On track`;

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
                    Spent:{' '}
                    {isBalanceVisible
                      ? formatMoney(spentMinor, currencyCode)
                      : DEFAULT_BALANCE_MASK}{' '}
                    / Limit:{' '}
                    {isBalanceVisible
                      ? formatMoney(limitMinor, currencyCode)
                      : DEFAULT_BALANCE_MASK}
                  </Text>
                  {canEdit ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setEditingCategoryId(cat.id);
                        setLimitInput(String(limitMinor));
                      }}
                      style={[
                        styles.smallBtn,
                        {
                          backgroundColor: tokens.surfaceElevated,
                          borderColor: tokens.borderControl,
                          borderRadius: radii.sm,
                        },
                      ]}
                    >
                      <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Set Limit</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })}

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              Smart Auto-Categorization Rules
            </Text>
            {canEdit ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setRuleCategoryId(expenseCategories[0]?.id ?? '');
                  setShowRuleModal(true);
                }}
                style={[
                  styles.smallBtn,
                  {
                    backgroundColor: tokens.accent,
                    borderColor: tokens.accent,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.onAccent }]}>Add Rule</Text>
              </Pressable>
            ) : null}
          </View>

          {rules.length === 0 ? (
            <EmptyStateCard
              title="No auto-categorization rules yet"
              cause="Add a keyword rule (for example GRAB or PLN) to auto-tag matching merchants."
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
                    borderRadius: radii.sm,
                    padding: spacing.md,
                  },
                ]}
              >
                <Text style={[styles.bucketLabel, { color: tokens.textPrimary }]}>
                  "{rule.pattern}" ({rule.matchType})
                </Text>
                <Text style={[styles.cycleSub, { color: tokens.accentText }]}>
                  {categories.find((c) => c.id === rule.categoryId)?.name ?? 'Category'}
                </Text>
              </View>
            ))
          )}
        </>
      )}

      <Modal
        visible={Boolean(editingCategoryId)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingCategoryId(null)}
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
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              Set Cycle Budget Limit ({currencyCode})
            </Text>
            <TextInput
              value={limitInput}
              onChangeText={setLimitInput}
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
            <View style={styles.modalRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setEditingCategoryId(null)}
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
                onPress={() => void handleSaveBudgetLimit()}
                style={[
                  styles.modalBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.sm },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.onAccent }]}>Save Limit</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showRuleModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRuleModal(false)}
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
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              Add Keyword Rule
            </Text>
            <TextInput
              value={rulePattern}
              onChangeText={setRulePattern}
              placeholder="e.g. GRAB or PLN"
              placeholderTextColor={tokens.textMuted}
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
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hChips}
            >
              {expenseCategories.map((cat) => (
                <Pressable
                  key={cat.id}
                  accessibilityRole="button"
                  onPress={() => setRuleCategoryId(cat.id)}
                  style={[
                    styles.smallBtn,
                    {
                      backgroundColor: ruleCategoryId === cat.id ? tokens.accent : tokens.surface,
                      borderColor: ruleCategoryId === cat.id ? tokens.accent : tokens.borderControl,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.btnText,
                      { color: ruleCategoryId === cat.id ? tokens.onAccent : tokens.textPrimary },
                    ]}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.modalRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowRuleModal(false)}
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
                onPress={() => void handleSaveRule()}
                style={[
                  styles.modalBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.sm },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.onAccent }]}>Save Rule</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  cycleCard: {
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cycleBtn: {
    minWidth: TOUCH_TARGET_MIN_PX,
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cycleCenter: { flex: 1, alignItems: 'center' },
  cycleTitle: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  cycleSub: { fontSize: 12 },
  card: { borderWidth: 1, gap: 12 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  bucketRow: { gap: 6 },
  bucketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  bucketLabel: { fontSize: 14, fontWeight: '600' },
  bucketAmount: { fontSize: 13, fontVariant: ['tabular-nums'] },
  barTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  catCard: { borderWidth: 1, gap: 8 },
  statusText: { fontSize: 12, fontWeight: '700' },
  smallBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: { fontSize: 13, fontWeight: '600' },
  ruleRow: {
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalCard: { borderWidth: 1, gap: 12 },
  input: { minHeight: TOUCH_TARGET_MIN_PX, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  hChips: { gap: TOUCH_TARGET_GAP_MIN_PX },
  modalRow: { flexDirection: 'row', gap: TOUCH_TARGET_GAP_MIN_PX },
  modalBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
