import { formatMoney } from '@kirafin/core';
import { radii, spacing } from '@kirafin/ui';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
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

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>Monthly review</Text>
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
        <Text style={[styles.label, { color: tokens.textSecondary }]}>Income</Text>
        <Text style={[styles.amount, { color: tokens.income }]}>{formatMoney(income, 'IDR')}</Text>
        <Text style={[styles.label, { color: tokens.textSecondary }]}>Expense</Text>
        <Text style={[styles.amount, { color: tokens.expense }]}>
          {formatMoney(expense, 'IDR')}
        </Text>
        <Text style={[styles.label, { color: tokens.textSecondary }]}>Net</Text>
        <Text style={[styles.amount, { color: tokens.textPrimary }]}>
          {formatMoney(income - expense, 'IDR')}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '700' },
  card: { borderWidth: 1, gap: 4 },
  label: { fontSize: 12 },
  amount: { fontSize: 20, fontWeight: '700' },
});
