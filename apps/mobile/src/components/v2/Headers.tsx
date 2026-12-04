import { radii, spacing } from '@kirafin/ui';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../hooks/useAppTheme';

export function ScreenHeader({
  title,
  subtitle,
  right,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly right?: ReactNode;
}) {
  const { tokens } = useAppTheme();
  return (
    <View style={styles.headerRow}>
      <View style={styles.headerText}>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  readonly title: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
}) {
  const { tokens } = useAppTheme();
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.action}>
          <Text style={[styles.actionText, { color: tokens.accentText }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function StatCard({
  label,
  value,
  hint,
  accent = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly hint?: string;
  readonly accent?: boolean;
}) {
  const { tokens } = useAppTheme();
  return (
    <View
      style={[
        styles.stat,
        {
          backgroundColor: accent ? tokens.accent : tokens.surface,
          borderColor: accent ? tokens.accent : tokens.borderSubtle,
        },
      ]}
    >
      <Text style={[styles.statLabel, { color: accent ? tokens.onAccent : tokens.textSecondary }]}>
        {label}
      </Text>
      <Text style={[styles.statValue, { color: accent ? tokens.onAccent : tokens.textPrimary }]}>
        {value}
      </Text>
      {hint ? (
        <Text style={[styles.statHint, { color: accent ? tokens.onAccent : tokens.textMuted }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerText: { flex: 1, gap: 2 },
  title: { fontSize: 28, lineHeight: 32, fontWeight: '600', letterSpacing: -0.4 },
  subtitle: { fontSize: 13 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 16, fontWeight: '600' },
  action: { minHeight: 32, justifyContent: 'center' },
  actionText: { fontSize: 12, fontWeight: '600' },
  stat: { flex: 1, borderWidth: 1, borderRadius: radii.md, padding: spacing.md, gap: 4 },
  statLabel: { fontSize: 11, fontWeight: '600' },
  statValue: { fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  statHint: { fontSize: 11 },
});
