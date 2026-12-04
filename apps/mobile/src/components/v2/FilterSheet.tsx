import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../hooks/useAppTheme';
import { WhiteBottomSheet } from '../WhiteBottomSheet';

export interface FilterOption {
  readonly value: string;
  readonly label: string;
}

export function FilterSheet({
  visible,
  onClose,
  kinds,
  kind,
  onKind,
  wallets,
  walletId,
  onWallet,
  onReset,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly kinds: readonly FilterOption[];
  readonly kind: string;
  readonly onKind: (value: string) => void;
  readonly wallets: readonly FilterOption[];
  readonly walletId: string;
  readonly onWallet: (value: string) => void;
  readonly onReset: () => void;
}) {
  const { tokens } = useAppTheme();

  const renderGroup = (
    title: string,
    options: readonly FilterOption[],
    selected: string,
    onSelect: (value: string) => void,
  ) => (
    <View style={styles.group}>
      <Text style={[styles.groupTitle, { color: tokens.textSecondary }]}>{title}</Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const active = option.value === selected;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(option.value)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                  borderColor: active ? tokens.accent : tokens.borderSubtle,
                  borderRadius: radii.chip,
                },
              ]}
            >
              <Text
                style={[styles.chipText, { color: active ? tokens.onAccent : tokens.textPrimary }]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <WhiteBottomSheet
      visible={visible}
      onClose={onClose}
      title="Filters"
      subtitle="Narrow the ledger"
    >
      {renderGroup('Type', kinds, kind, onKind)}
      {renderGroup('Wallet', wallets, walletId, onWallet)}
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          onPress={onReset}
          style={[
            styles.secondary,
            { borderColor: tokens.borderControl, borderRadius: radii.control },
          ]}
        >
          <Text style={[styles.buttonText, { color: tokens.textPrimary }]}>Reset</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={[styles.primary, { backgroundColor: tokens.accent, borderRadius: radii.control }]}
        >
          <Text style={[styles.buttonText, { color: tokens.onAccent }]}>Apply</Text>
        </Pressable>
      </View>
    </WhiteBottomSheet>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.xs },
  groupTitle: { fontSize: 12, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  footer: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm },
  secondary: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { flex: 2, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 13, fontWeight: '700' },
});
