import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { AlertCircle, Inbox, RotateCw } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../hooks/useAppTheme';

export function SkeletonBlock({
  width = '100%',
  height = 16,
  radius = 8,
}: {
  readonly width?: number | `${number}%`;
  readonly height?: number;
  readonly radius?: number;
}) {
  const { tokens } = useAppTheme();
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius,
        backgroundColor: tokens.surfaceElevated,
      }}
    />
  );
}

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
      <View style={styles.skeletonStack}>
        <SkeletonBlock width="45%" height={14} />
        <SkeletonBlock width="85%" height={22} />
        <SkeletonBlock width="65%" height={14} />
      </View>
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
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: tokens.surfaceElevated, borderRadius: radii.full },
        ]}
      >
        <Inbox size={20} color={tokens.textSecondary} strokeWidth={1.75} />
      </View>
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
              borderRadius: radii.full,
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
  retryLabel = 'Coba Lagi',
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
      <View style={styles.errorHeader}>
        <AlertCircle size={18} color={tokens.expense} strokeWidth={2} />
        <Text style={[styles.title, { color: tokens.expense }]}>{title}</Text>
      </View>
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
            borderRadius: radii.full,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <View style={styles.retryInner}>
          <RotateCw size={14} color={tokens.textPrimary} strokeWidth={2} />
          <Text style={[styles.buttonText, { color: tokens.textPrimary }]}>{retryLabel}</Text>
        </View>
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
  skeletonStack: {
    width: '100%',
    gap: 10,
  },
  iconCircle: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 16,
    fontWeight: '600',
  },
  bodyText: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    minHeight: TOUCH_TARGET_MIN_PX,
    minWidth: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  retryInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  buttonText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 14,
    fontWeight: '700',
  },
});
