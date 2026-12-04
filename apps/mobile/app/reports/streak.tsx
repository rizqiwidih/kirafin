import { radii, spacing } from '@kirafin/ui';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useSessionStore } from '../../src/stores';

export default function StreakScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const userId = useSessionStore((s) => s.user.id);

  const [stats] = useState(() =>
    activeWorkspaceId
      ? mobileRepository.getOrInitGamificationStats(activeWorkspaceId, userId)
      : null,
  );

  if (!stats || (stats.currentStreakDays === 0 && stats.longestStreakDays === 0)) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: tokens.bg }]}
        contentContainerStyle={[styles.content, { padding: spacing.md }]}
      >
        <EmptyStateCard
          title="No streak yet"
          cause="No streak yet. Log one transaction to start."
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>Streak</Text>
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
        <Text style={[styles.label, { color: tokens.textSecondary }]}>Current streak</Text>
        <Text style={[styles.big, { color: tokens.textPrimary }]}>
          {stats.currentStreakDays} days
        </Text>
        <Text style={[styles.label, { color: tokens.textSecondary }]}>Longest streak</Text>
        <Text style={[styles.big, { color: tokens.textPrimary }]}>
          {stats.longestStreakDays} days
        </Text>
        <Text style={[styles.label, { color: tokens.textSecondary }]}>
          Last logged: {stats.lastLoggedDate ?? 'none'}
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
  big: { fontSize: 24, fontWeight: '700' },
});
