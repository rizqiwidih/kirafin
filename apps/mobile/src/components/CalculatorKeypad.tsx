import { evaluateCalculatorExpression, formatMoney } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../hooks/useAppTheme';
import { triggerHaptic } from '../utils/haptics';

interface CalculatorKeypadProps {
  readonly expression: string;
  readonly currencyCode: string;
  readonly onChangeExpression: (next: string) => void;
  readonly surfaceVariant?: 'theme' | 'sheet';
}

const KEY_ROWS: readonly (readonly string[])[] = [
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '-'],
  ['000', '0', '⌫', '+'],
];

export function CalculatorKeypad({
  expression,
  currencyCode,
  onChangeExpression,
  surfaceVariant = 'theme',
}: CalculatorKeypadProps) {
  const { tokens } = useAppTheme();
  const isSheet = surfaceVariant === 'sheet';

  const cardBg = isSheet ? tokens.sheetSurface : tokens.surfaceElevated;
  const keyBg = isSheet ? tokens.sheetBg : tokens.surfaceElevated;
  const opBg = isSheet ? tokens.sheetSurface : tokens.surface;
  const borderCol = isSheet ? tokens.sheetBorder : tokens.borderControl;
  const textCol = isSheet ? tokens.sheetTextPrimary : tokens.textPrimary;
  const mutedCol = isSheet ? tokens.sheetTextSecondary : tokens.textSecondary;
  const opTextCol = isSheet ? tokens.sheetAccentText : tokens.accentText;

  let evaluatedValue = 0;
  let hasParseError = false;
  try {
    evaluatedValue = expression ? evaluateCalculatorExpression(expression) : 0;
  } catch {
    hasParseError = true;
  }

  function handleKeyPress(key: string) {
    void triggerHaptic('light');
    if (key === '⌫') {
      onChangeExpression(expression.slice(0, -1));
      return;
    }

    if (key === 'C') {
      onChangeExpression('');
      return;
    }

    if (key === '=') {
      if (!hasParseError && expression) {
        onChangeExpression(String(Math.max(0, evaluatedValue)));
      }
      return;
    }

    const isOperator = ['+', '-', '×', '÷'].includes(key);
    const lastChar = expression.slice(-1);
    if (isOperator && (!expression || ['+', '-', '×', '÷'].includes(lastChar))) {
      return;
    }

    onChangeExpression(`${expression}${key}`);
  }

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.displayBox,
          {
            backgroundColor: cardBg,
            borderColor: hasParseError ? tokens.expense : borderCol,
            borderRadius: radii.md,
            padding: spacing.md,
          },
        ]}
      >
        <Text style={[styles.expressionText, { color: mutedCol }]} numberOfLines={1}>
          {expression || '0'}
        </Text>
        <View style={styles.previewRow}>
          <Text style={[styles.evaluatedText, { color: textCol }]}>
            {formatMoney(Math.max(0, evaluatedValue), currencyCode)}
          </Text>
          <View style={styles.utilityActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Hapus hitungan"
              onPress={() => handleKeyPress('C')}
              style={[
                styles.utilityButton,
                {
                  backgroundColor: keyBg,
                  borderColor: borderCol,
                  borderRadius: radii.full,
                },
              ]}
            >
              <Text style={[styles.utilityLabel, { color: textCol }]}>C</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Hitung hasil"
              onPress={() => handleKeyPress('=')}
              style={[
                styles.utilityButton,
                {
                  backgroundColor: tokens.accent,
                  borderColor: tokens.accent,
                  borderRadius: radii.full,
                },
              ]}
            >
              <Text style={[styles.utilityLabel, { color: tokens.onAccent }]}>=</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.grid}>
        {KEY_ROWS.map((row) => (
          <View key={row.join('-')} style={styles.row}>
            {row.map((key) => {
              const isOperator = ['+', '-', '×', '÷'].includes(key);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={`Tombol ${key}`}
                  onPress={() => handleKeyPress(key)}
                  style={({ pressed }) => [
                    styles.keyButton,
                    {
                      backgroundColor: isOperator ? opBg : keyBg,
                      borderColor: borderCol,
                      borderRadius: radii.sm,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.keyText, { color: isOperator ? opTextCol : textCol }]}>
                    {key}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  displayBox: {
    borderWidth: 1,
    gap: 6,
  },
  expressionText: {
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TOUCH_TARGET_GAP_MIN_PX,
  },
  evaluatedText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  utilityActions: {
    flexDirection: 'row',
    gap: TOUCH_TARGET_GAP_MIN_PX,
  },
  utilityButton: {
    minWidth: TOUCH_TARGET_MIN_PX,
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  utilityLabel: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 16,
    fontWeight: '700',
  },
  grid: {
    gap: TOUCH_TARGET_GAP_MIN_PX,
  },
  row: {
    flexDirection: 'row',
    gap: TOUCH_TARGET_GAP_MIN_PX,
  },
  keyButton: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
