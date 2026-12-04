import { DEFAULT_BALANCE_MASK, formatMoney } from '@kirafin/core';
import { radii, spacing } from '@kirafin/ui';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAppTheme } from '../../hooks/useAppTheme';
import { usePreferencesStore } from '../../stores';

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
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const [cardSize, setCardSize] = useState({ width: 0, height: 0 });
  const isId = locale === 'id';

  return (
    <View
      onLayout={(e) => {
        const nextWidth = Math.round(e.nativeEvent.layout.width);
        const nextHeight = Math.round(e.nativeEvent.layout.height);
        if (nextWidth > 0 && nextHeight > 0) {
          setCardSize((prev) =>
            prev.width === nextWidth && prev.height === nextHeight
              ? prev
              : { width: nextWidth, height: nextHeight },
          );
        }
      }}
      style={[
        styles.card,
        {
          borderRadius: radii.card,
          borderColor: tokens.borderSubtle,
          backgroundColor: tokens.accent,
        },
      ]}
    >
      {cardSize.width > 0 && cardSize.height > 0 ? (
        <Svg
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          width={cardSize.width}
          height={cardSize.height}
          viewBox={`0 0 ${cardSize.width} ${cardSize.height}`}
        >
          <Defs>
            <LinearGradient id="balanceFill" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={tokens.gradientStart} />
              <Stop offset="0.55" stopColor={tokens.accent} />
              <Stop offset="1" stopColor={tokens.gradientMid} />
            </LinearGradient>
          </Defs>
          <Rect width={cardSize.width} height={cardSize.height} fill="url(#balanceFill)" />
        </Svg>
      ) : null}

      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.label}>{isId ? 'Saldo tersedia' : 'Available balance'}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              masked
                ? isId
                  ? 'Tampilkan saldo'
                  : 'Show balance'
                : isId
                  ? 'Sembunyikan saldo'
                  : 'Hide balance'
            }
            onPress={onToggleMasked}
            style={styles.eye}
          >
            <Text style={styles.eyeText}>
              {masked ? (isId ? 'Tampilkan' : 'Show') : isId ? 'Sembunyikan' : 'Hide'}
            </Text>
          </Pressable>
        </View>

        <Text
          adjustsFontSizeToFit
          numberOfLines={1}
          style={styles.amount}
          accessibilityLabel={
            masked
              ? isId
                ? 'Saldo disembunyikan'
                : 'Balance hidden'
              : formatMoney(balanceMinor, currencyCode)
          }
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
