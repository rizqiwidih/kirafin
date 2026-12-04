import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../hooks/useAppTheme';

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  readonly options: ReadonlyArray<{ value: T; label: string }>;
  readonly value: T;
  readonly onChange: (value: T) => void;
}) {
  const { tokens } = useAppTheme();
  return (
    <View style={[styles.track, { backgroundColor: tokens.surfaceElevated }]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={[
              styles.item,
              { backgroundColor: active ? tokens.accent : 'transparent', borderRadius: radii.full },
            ]}
          >
            <Text
              style={[styles.label, { color: active ? tokens.onAccent : tokens.textSecondary }]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radii.full, padding: 3, gap: 2 },
  item: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX - 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  label: { fontSize: 12, fontWeight: '600' },
});
