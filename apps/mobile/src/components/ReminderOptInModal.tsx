import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../hooks/useAppTheme';

export interface ReminderOptInModalProps {
  readonly visible: boolean;
  readonly onAllowNotifications: () => void;
  readonly onDismiss: () => void;
}

export function ReminderOptInModal({
  visible,
  onAllowNotifications,
  onDismiss,
}: ReminderOptInModalProps) {
  const { tokens } = useAppTheme();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderTopLeftRadius: radii.lg,
              borderTopRightRadius: radii.lg,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: tokens.borderControl }]} />

          <Text style={[styles.title, { color: tokens.textPrimary }]}>
            Want reminders before bills are due?
          </Text>
          <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
            Kirafin sends only essential local reminders. Adjust each type anytime in Settings.
          </Text>

          <View style={styles.rowList}>
            <View
              style={[
                styles.itemRow,
                { backgroundColor: tokens.surfaceElevated, borderRadius: radii.md },
              ]}
            >
              <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                Recurring bills tomorrow
              </Text>
              <Text style={[styles.itemDesc, { color: tokens.textSecondary }]}>
                Subscriptions and installments 1 day before due date
              </Text>
            </View>

            <View
              style={[
                styles.itemRow,
                { backgroundColor: tokens.surfaceElevated, borderRadius: radii.md },
              ]}
            >
              <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                Budget nearing limit
              </Text>
              <Text style={[styles.itemDesc, { color: tokens.textSecondary }]}>
                When cycle spending reaches 80% of cap
              </Text>
            </View>

            <View
              style={[
                styles.itemRow,
                { backgroundColor: tokens.surfaceElevated, borderRadius: radii.md },
              ]}
            >
              <Text style={[styles.itemTitle, { color: tokens.textPrimary }]}>
                Credit card or PayLater due in 3 days
              </Text>
              <Text style={[styles.itemDesc, { color: tokens.textSecondary }]}>
                Helps you settle early and avoid late fees
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={onAllowNotifications}
            style={[
              styles.primaryBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.full },
            ]}
          >
            <Text style={[styles.primaryText, { color: tokens.onAccent }]}>
              Allow Notifications
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={onDismiss}
            style={[styles.secondaryBtn, { borderRadius: radii.full }]}
          >
            <Text style={[styles.secondaryText, { color: tokens.textSecondary }]}>Not Now</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  sheet: {
    borderTopWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 6,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
  },
  rowList: {
    gap: 8,
    marginVertical: 6,
  },
  itemRow: {
    padding: spacing.md,
    gap: 2,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemDesc: {
    fontSize: 12,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  primaryText: {
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
