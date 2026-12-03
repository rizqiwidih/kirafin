import { DEFAULT_BALANCE_MASK, splitNestedCurrencyParts } from '@kirafin/core';
import { StyleSheet, Text, type TextStyle } from 'react-native';
import { useAppTheme } from '../hooks/useAppTheme';

export interface NestedCurrencyTextProps {
  readonly amountMinor: number;
  readonly currencyCode: string;
  readonly visible: boolean;
  readonly primarySize?: number;
  readonly prefixSize?: number;
  readonly tailSize?: number;
  readonly primaryColor?: string;
  readonly tailColor?: string;
  readonly showPlusSign?: boolean;
  readonly style?: TextStyle;
}

export function NestedCurrencyText({
  amountMinor,
  currencyCode,
  visible,
  primarySize = 32,
  prefixSize = 18,
  tailSize = 20,
  primaryColor,
  tailColor,
  showPlusSign = false,
  style,
}: NestedCurrencyTextProps) {
  const { tokens } = useAppTheme();
  const mainColor = primaryColor ?? tokens.textPrimary;
  const mutedColor = tailColor ?? tokens.textMuted;

  if (!visible) {
    return (
      <Text
        style={[
          styles.base,
          { fontSize: primarySize, color: mainColor, lineHeight: Math.round(primarySize * 1.18) },
          style,
        ]}
      >
        {DEFAULT_BALANCE_MASK}
      </Text>
    );
  }

  const parts = splitNestedCurrencyParts(amountMinor, currencyCode, { showPlusSign });

  return (
    <Text
      style={[
        styles.base,
        { fontSize: primarySize, color: mainColor, lineHeight: Math.round(primarySize * 1.18) },
        style,
      ]}
    >
      {parts.sign ? (
        <Text style={{ fontSize: prefixSize, color: mainColor }}>{parts.sign}</Text>
      ) : null}
      <Text style={[styles.prefix, { fontSize: prefixSize, color: mutedColor }]}>
        {parts.prefix}{' '}
      </Text>
      <Text style={[styles.major, { fontSize: primarySize, color: mainColor }]}>{parts.major}</Text>
      {parts.tail ? (
        <Text style={[styles.tail, { fontSize: tailSize, color: mutedColor }]}>{parts.tail}</Text>
      ) : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  prefix: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontWeight: '600',
  },
  major: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontWeight: '700',
  },
  tail: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontWeight: '600',
  },
});
