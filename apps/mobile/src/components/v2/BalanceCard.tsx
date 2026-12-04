import { DEFAULT_BALANCE_MASK, formatMoney } from '@kirafin/core';
import { radii, spacing } from '@kirafin/ui';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAppTheme } from '../../hooks/useAppTheme';

export function BalanceCard({
  balanceMinor,
  currencyCode,
  masked,
  onToggleMasked,
  actions,
}: {
  readonly balanceMinor: number;
  readonly currencyCode: string;
  readonly masked: boolean;
  readonly onToggleMasked: () => void;
  readonly actions: ReactNode;
}) {
  const { tokens } = useAppTheme();

  return (
    <View style={[styles.card, { borderRadius: radii.card, borderColor: tokens.borderSubtle }]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="balanceFill" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={tokens.gradientStart} />
            <Stop offset="0.55" stopColor={tokens.accent} />
            <Stop offset="1" stopColor={tokens.gradientMid} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#balanceFill)" />
      </Svg>

      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.label}>Available balance</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={masked ? 'Show balance' : 'Hide balance'}
            onPress={onToggleMasked}
            style={styles.eye}
          >
            <Text style={styles.eyeText}>{masked ? 'Show' : 'Hide'}</Text>
          </Pressable>
        </View>

        <Text
          adjustsFontSizeToFit
          numberOfLines={1}
          style={styles.amount}
          accessibilityLabel={masked ? 'Balance hidden' : formatMoney(balanceMinor, currencyCode)}
        >
          {masked ? DEFAULT_BALANCE_MASK : formatMoney(balanceMinor, currencyCode)}
        </Text>

        <View style={styles.actions}>{actions}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { color: 'rgba(255,255,255,0.82)', fontSize: 12, fontWeight: '600' },
  eye: { minHeight: 32, justifyContent: 'center' },
  eyeText: { color: 'rgba(255,255,255,0.92)', fontSize: 12, fontWeight: '600' },
  amount: {
    color: '#FFFFFF',
    fontFamily: 'Sora_300Light',
    fontVariant: ['tabular-nums'],
    fontSize: 48,
    lineHeight: 54,
    letterSpacing: -1.2,
  },
  actions: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs },
});
