import { getUiCopy } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { BellRing, CalendarClock, CreditCard, PieChart } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../hooks/useAppTheme';
import { usePreferencesStore } from '../stores';
import { triggerHaptic } from '../utils/haptics';
import { WhiteBottomSheet } from './WhiteBottomSheet';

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
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const copy = getUiCopy(locale);

  const benefits = [
    {
      key: 'bills',
      icon: CalendarClock,
      text: copy.onboarding.reminderItemBills,
    },
    {
      key: 'budget',
      icon: PieChart,
      text: copy.onboarding.reminderItemBudget,
    },
    {
      key: 'credit',
      icon: CreditCard,
      text: copy.onboarding.reminderItemCredit,
    },
  ] as const;

  return (
    <WhiteBottomSheet
      visible={visible}
      onClose={onDismiss}
      snapPoints={['58%', '76%']}
      scrollable={false}
    >
      <View style={styles.container}>
        <View
          style={[styles.iconBadge, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
        >
          <BellRing size={24} color={tokens.onAccent} strokeWidth={2} />
        </View>

        <Text style={[styles.title, { color: tokens.sheetTextPrimary }]}>
          {copy.onboarding.reminderTitle}
        </Text>
        <Text style={[styles.subtitle, { color: tokens.sheetTextSecondary }]}>
          {copy.onboarding.reminderSubtitle}
        </Text>

        <View
          style={[
            styles.benefitCard,
            {
              backgroundColor: tokens.sheetSurface,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          {benefits.map((item, idx) => {
            const Icon = item.icon;
            return (
              <View
                key={item.key}
                style={[
                  styles.benefitRow,
                  idx > 0
                    ? { borderTopWidth: 1, borderTopColor: tokens.sheetBorder, paddingTop: 10 }
                    : null,
                ]}
              >
                <Icon size={18} color={tokens.sheetAccentText} strokeWidth={2} />
                <Text style={[styles.benefitText, { color: tokens.sheetTextPrimary }]}>
                  {item.text}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void triggerHaptic('medium');
              onAllowNotifications();
            }}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: tokens.accent,
                borderRadius: radii.full,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
              {copy.onboarding.allowNotifications}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void triggerHaptic('light');
              onDismiss();
            }}
            style={({ pressed }) => [
              styles.secondaryBtn,
              {
                backgroundColor: tokens.sheetSurface,
                borderRadius: radii.full,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: tokens.sheetTextPrimary }]}>
              {copy.onboarding.notNow}
            </Text>
          </Pressable>
        </View>
      </View>
    </WhiteBottomSheet>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  iconBadge: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 21,
    fontWeight: '700',
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 14,
    lineHeight: 20,
  },
  benefitCard: {
    gap: 10,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  benefitText: {
    flex: 1,
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 13,
    lineHeight: 19,
  },
  actions: {
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  primaryBtnText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 2,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  secondaryBtnText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 14,
    fontWeight: '600',
  },
});
