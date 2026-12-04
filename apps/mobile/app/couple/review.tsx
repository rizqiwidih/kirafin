import { formatMoney } from '@kirafin/core';
import { radii, spacing } from '@kirafin/ui';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ScreenHeader } from '../../src/components/v2/Headers';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useSessionStore } from '../../src/stores';

export default function CoupleReviewScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const currentUser = useSessionStore((s) => s.user);
  const activeRole = useSessionStore((s) => s.activeRole);
  const transactions = useMemo(
    () =>
      activeWorkspaceId
        ? mobileRepository.listTransactions({
            workspaceId: activeWorkspaceId,
            role: activeRole,
            userId: currentUser.id,
          })
        : [],
    [activeWorkspaceId, activeRole, currentUser.id],
  );

  const expense = transactions
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amountMinor, 0);
  const income = transactions
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amountMinor, 0);

  const rows = [
    { key: 'income', label: 'Income', amount: income, color: tokens.income },
    { key: 'expense', label: 'Expense', amount: expense, color: tokens.expense },
    { key: 'net', label: 'Net', amount: income - expense, color: tokens.textPrimary },
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <ScreenHeader title="Monthly review" />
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
        {rows.map((row, index) => (
          <View
            key={row.key}
            style={[
              styles.row,
              index > 0 ? { borderTopWidth: 1, borderTopColor: tokens.borderSubtle } : null,
            ]}
          >
            <Text style={[styles.label, { color: tokens.textSecondary }]}>{row.label}</Text>
            <Text style={[styles.amount, { color: row.color }]}>
              {formatMoney(row.amount, 'IDR')}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  card: { borderWidth: 1 },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  label: { fontSize: 13, fontWeight: '500' },
  amount: { fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
