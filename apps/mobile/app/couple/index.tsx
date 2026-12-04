import { coupleSummary, formatMoney, getLocalDateParts, getPaydayCycleBounds } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
import { ScreenHeader, SectionHeader } from '../../src/components/v2/Headers';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

export default function CoupleHubScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const currentUser = useSessionStore((s) => s.user);
  const activeRole = useSessionStore((s) => s.activeRole);
  const activeWorkspace = useSessionStore((s) =>
    s.workspaces.find((workspace) => workspace.id === s.activeWorkspaceId),
  );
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

  const cycleBounds = getPaydayCycleBounds({
    referenceIsoUtc: new Date().toISOString(),
    paydayDay: activeWorkspace?.paydayDay ?? 1,
    weekendShift: activeWorkspace?.paydayWeekendShift ?? 'none',
  });
  const cycleTransactions = transactions.filter((tx) => {
    const day = getLocalDateParts(tx.occurredAt).isoDate;
    return day >= cycleBounds.startDate && day <= cycleBounds.endDate;
  });

  const summary = coupleSummary({
    goals: goals.map((goal) => ({ targetMinor: goal.targetMinor, savedMinor: goal.savedMinor })),
    wallets: wallets.map((wallet) => ({
      cachedBalanceMinor: wallet.cachedBalanceMinor,
      includeInTotalBalance: wallet.includeInTotalBalance,
      isArchived: wallet.isArchived,
    })),
    cycleTransactions: cycleTransactions.map((tx) => ({
      amountMinor: tx.amountMinor,
      type: tx.type,
    })),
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
      <ScreenHeader title={isId ? 'Ruang pasangan' : 'Couple space'} />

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
        <Text style={[styles.meta, { color: tokens.textSecondary }]}>
          {isId ? 'Progres target' : 'Goal progress'}
        </Text>
        <Text style={[styles.big, { color: tokens.textPrimary }]}>{summary.goalProgressPct}%</Text>
        <View style={styles.summaryRow}>
          <Text style={[styles.meta, { color: tokens.textSecondary }]}>
            {isId ? 'Saldo bersama' : 'Shared balance'}
          </Text>
          <Text style={[styles.summaryValue, { color: tokens.textPrimary }]}>
            {formatMoney(summary.sharedTotalMinor, 'IDR')}
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={[styles.meta, { color: tokens.textSecondary }]}>
            {isId ? 'Belanja siklus ini' : 'Cycle spend'}
          </Text>
          <Text style={[styles.summaryValue, { color: tokens.textPrimary }]}>
            {formatMoney(summary.cycleSpendMinor, 'IDR')}
          </Text>
        </View>
      </View>

      <View style={styles.sectionBlock}>
        <SectionHeader title={isId ? 'Pintasan' : 'Shortcuts'} />
        <View
          style={[
            styles.groupCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.card,
            },
          ]}
        >
          {entries.map((entry, index) => (
            <Pressable
              key={entry.route}
              accessibilityRole="button"
              onPress={() => router.push(entry.route)}
              style={({ pressed }) => [
                styles.row,
                index > 0 ? { borderTopWidth: 1, borderTopColor: tokens.borderSubtle } : null,
                { opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Text style={[styles.rowText, { color: tokens.textPrimary }]}>{entry.title}</Text>
              <ChevronRight size={16} color={tokens.textMuted} strokeWidth={2} />
            </Pressable>
          ))}
        </View>
      </View>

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
  card: { borderWidth: 1, gap: spacing.xs },
  big: { fontSize: 32, fontWeight: '600', fontVariant: ['tabular-nums'] },
  meta: { fontSize: 12 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  summaryValue: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  sectionBlock: { gap: spacing.xs },
  groupCard: { borderWidth: 1, overflow: 'hidden' },
  row: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowText: { flex: 1, fontSize: 14, fontWeight: '600' },
});
