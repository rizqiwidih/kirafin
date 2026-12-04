import { radii, spacing } from '@kirafin/ui';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../hooks/useAppTheme';

export function ActionPill({
  icon: Icon,
  label,
  onPress,
  onDark = false,
}: {
  readonly icon: LucideIcon;
  readonly label: string;
  readonly onPress: () => void;
  readonly onDark?: boolean;
}) {
  const { tokens } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.wrap, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View
        style={[
          styles.circle,
          {
            backgroundColor: onDark ? 'rgba(255,255,255,0.16)' : tokens.surfaceElevated,
            borderColor: onDark ? 'rgba(255,255,255,0.28)' : tokens.borderSubtle,
          },
        ]}
      >
        <Icon size={20} color={onDark ? '#FFFFFF' : tokens.textPrimary} strokeWidth={1.8} />
      </View>
      <Text
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        numberOfLines={1}
        style={[styles.label, { color: onDark ? '#FFFFFF' : tokens.textSecondary }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', gap: spacing.xs },
  circle: {
    width: 48,
    height: 48,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 11, fontWeight: '600', minHeight: 14 },
});
