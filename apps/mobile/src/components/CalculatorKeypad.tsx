import { evaluateCalculatorExpression, formatMoney } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../hooks/useAppTheme';

interface CalculatorKeypadProps {
  readonly expression: string;
  readonly currencyCode: string;
  readonly onChangeExpression: (next: string) => void;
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
}: CalculatorKeypadProps) {
  const { tokens } = useAppTheme();

  let evaluatedValue = 0;
  let hasParseError = false;
  try {
    evaluatedValue = expression ? evaluateCalculatorExpression(expression) : 0;
  } catch {
    hasParseError = true;
  }

  function handleKeyPress(key: string) {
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
            backgroundColor: tokens.surfaceElevated,
            borderColor: hasParseError ? tokens.expense : tokens.borderControl,
            borderRadius: radii.md,
            padding: spacing.md,
          },
        ]}
      >
        <Text style={[styles.expressionText, { color: tokens.textSecondary }]} numberOfLines={1}>
          {expression || '0'}
        </Text>
        <View style={styles.previewRow}>
          <Text style={[styles.evaluatedText, { color: tokens.textPrimary }]}>
            {formatMoney(Math.max(0, evaluatedValue), currencyCode)}
          </Text>
          <View style={styles.utilityActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear expression"
              onPress={() => handleKeyPress('C')}
              style={[
                styles.utilityButton,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Text style={[styles.utilityLabel, { color: tokens.textPrimary }]}>C</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Evaluate expression"
              onPress={() => handleKeyPress('=')}
              style={[
                styles.utilityButton,
                {
                  backgroundColor: tokens.accent,
                  borderColor: tokens.accent,
                  borderRadius: radii.sm,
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
                  accessibilityLabel={`Key ${key}`}
                  onPress={() => handleKeyPress(key)}
                  style={({ pressed }) => [
                    styles.keyButton,
                    {
                      backgroundColor: isOperator ? tokens.surface : tokens.surfaceElevated,
                      borderColor: tokens.borderControl,
                      borderRadius: radii.sm,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.keyText,
                      { color: isOperator ? tokens.accentText : tokens.textPrimary },
                    ]}
                  >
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
    paddingHorizontal: 12,
  },
  utilityLabel: {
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
    minHeight: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
