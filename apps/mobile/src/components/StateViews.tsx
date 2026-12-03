import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../hooks/useAppTheme';

export function LoadingStateCard({ label }: { readonly label: string }) {
  const { tokens } = useAppTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={[
        styles.card,
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.borderSubtle,
          borderRadius: radii.md,
          padding: spacing.lg,
        },
      ]}
    >
      <ActivityIndicator color={tokens.accentText} />
      <Text style={[styles.bodyText, { color: tokens.textSecondary }]}>{label}</Text>
    </View>
  );
}

export function EmptyStateCard({
  title,
  cause,
  actionLabel,
  onAction,
}: {
  readonly title: string;
  readonly cause: string;
  readonly actionLabel?: string | undefined;
  readonly onAction?: (() => void) | undefined;
}) {
  const { tokens } = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.borderSubtle,
          borderRadius: radii.md,
          padding: spacing.lg,
        },
      ]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>{title}</Text>
      <Text style={[styles.bodyText, { color: tokens.textSecondary }]}>{cause}</Text>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: tokens.accent,
              borderRadius: radii.sm,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Text style={[styles.buttonText, { color: tokens.onAccent }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ErrorStateCard({
  title,
  cause,
  retryLabel = 'Retry',
  onRetry,
}: {
  readonly title: string;
  readonly cause: string;
  readonly retryLabel?: string;
  readonly onRetry: () => void;
}) {
  const { tokens } = useAppTheme();
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.card,
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.expense,
          borderRadius: radii.md,
          padding: spacing.lg,
        },
      ]}
    >
      <Text style={[styles.title, { color: tokens.expense }]}>{title}</Text>
      <Text style={[styles.bodyText, { color: tokens.textSecondary }]}>{cause}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: tokens.surfaceElevated,
            borderColor: tokens.borderControl,
            borderWidth: 1,
            borderRadius: radii.sm,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Text style={[styles.buttonText, { color: tokens.textPrimary }]}>{retryLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    gap: 10,
    alignItems: 'flex-start',
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    minHeight: TOUCH_TARGET_MIN_PX,
    minWidth: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
