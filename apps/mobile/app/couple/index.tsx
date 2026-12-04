import { coupleSummary, formatMoney } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

export default function CoupleHubScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const currentUser = useSessionStore((s) => s.user);
  const activeRole = useSessionStore((s) => s.activeRole);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';

  const { goals, wallets, transactions } = useMemo(() => {
    if (!activeWorkspaceId) {
      return { goals: [], wallets: [], transactions: [] };
    }
    return {
      goals: mobileRepository.listGoals(activeWorkspaceId),
      wallets: mobileRepository.listWallets({
        workspaceId: activeWorkspaceId,
        role: activeRole,
        userId: currentUser.id,
      }),
      transactions: mobileRepository.listTransactions({
        workspaceId: activeWorkspaceId,
        role: activeRole,
        userId: currentUser.id,
      }),
    };
  }, [activeWorkspaceId, activeRole, currentUser.id]);

  const summary = coupleSummary({
    goals: goals.map((goal) => ({ targetMinor: goal.targetMinor, savedMinor: goal.savedMinor })),
    wallets: wallets.map((wallet) => ({
      cachedBalanceMinor: wallet.cachedBalanceMinor,
      includeInTotalBalance: wallet.includeInTotalBalance,
    })),
    cycleTransactions: transactions.map((tx) => ({ amountMinor: tx.amountMinor, type: tx.type })),
  });

  const entries = [
    { route: '/couple/wallets' as const, title: isId ? 'Dompet bersama' : 'Shared wallets' },
    { route: '/couple/review' as const, title: isId ? 'Review bulanan' : 'Monthly review' },
    { route: '/couple/loans' as const, title: isId ? 'Pinjaman pasangan' : 'Couple loans' },
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>
        {isId ? 'Ruang pasangan' : 'Couple space'}
      </Text>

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
        <Text style={[styles.meta, { color: tokens.textSecondary }]}>
          {isId ? 'Progres target' : 'Goal progress'}
        </Text>
        <Text style={[styles.big, { color: tokens.textPrimary }]}>{summary.goalProgressPct}%</Text>
        <Text style={[styles.meta, { color: tokens.textSecondary }]}>
          {isId ? 'Saldo bersama' : 'Shared balance'}:{' '}
          {formatMoney(summary.sharedTotalMinor, 'IDR')}
        </Text>
        <Text style={[styles.meta, { color: tokens.textSecondary }]}>
          {isId ? 'Belanja siklus ini' : 'Cycle spend'}:{' '}
          {formatMoney(summary.cycleSpendMinor, 'IDR')}
        </Text>
      </View>

      {entries.map((entry) => (
        <Pressable
          key={entry.route}
          accessibilityRole="button"
          onPress={() => router.push(entry.route)}
          style={[
            styles.row,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.rowText, { color: tokens.textPrimary }]}>{entry.title}</Text>
        </Pressable>
      ))}

      {wallets.length === 0 ? (
        <EmptyStateCard
          title={isId ? 'Belum ada dompet' : 'No wallets yet'}
          cause={isId ? 'Tambahkan dompet bersama.' : 'Add a shared wallet.'}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '700' },
  card: { borderWidth: 1, gap: 6 },
  big: { fontSize: 30, fontWeight: '700' },
  meta: { fontSize: 12 },
  row: { borderWidth: 1, minHeight: TOUCH_TARGET_MIN_PX, justifyContent: 'center' },
  rowText: { fontSize: 14, fontWeight: '600' },
});
