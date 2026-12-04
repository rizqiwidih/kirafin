import { formatMoney } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../hooks/useAppTheme';

export function TransactionRow({
  title,
  meta,
  amountMinor,
  positive,
  onPress,
  icon,
}: {
  readonly title: string;
  readonly meta: string;
  readonly amountMinor: number;
  readonly positive: boolean;
  readonly onPress?: () => void;
  readonly icon?: ReactNode;
}) {
  const { tokens } = useAppTheme();

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.icon, { backgroundColor: tokens.surfaceElevated }]}>{icon}</View>
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.title, { color: tokens.textPrimary }]}>
          {title}
        </Text>
        <Text numberOfLines={1} style={[styles.meta, { color: tokens.textSecondary }]}>
          {meta}
        </Text>
      </View>
      <Text
        style={[
          styles.amount,
          { color: positive ? tokens.income : tokens.textPrimary, fontFamily: 'Sora_600SemiBold' },
        ]}
      >
        {positive ? '+' : ''}
        {formatMoney(amountMinor, 'IDR')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: TOUCH_TARGET_MIN_PX,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12 },
  amount: { fontSize: 14, fontVariant: ['tabular-nums'] },
});
