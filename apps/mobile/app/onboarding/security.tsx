import { getPaydayCycleBounds, getUiCopy } from '@kirafin/core';
import { darkTheme, radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { CheckCircle2, Cloud, KeyRound } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ReminderOptInModal } from '../../src/components/ReminderOptInModal';
import {
  useBillsQuery,
  useBudgetsQuery,
  useCategoriesQuery,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import {
  getReminderNotificationPermissionGranted,
  requestReminderNotificationPermission,
  syncScheduledReminders,
} from '../../src/services/reminderScheduler';
import { useLockStore, usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

export default function OnboardingSecurityScreen() {
  const router = useRouter();
  const user = useSessionStore((s) => s.user);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const workspaces = useSessionStore((s) => s.workspaces);
  const hasConfiguredPin = useLockStore((s) => s.hasConfiguredPin);
  const unlock = useLockStore((s) => s.unlock);

  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const tonePersona = usePreferencesStore((s) => s.tonePersona);
  const remindRecurringBillsH1 = usePreferencesStore((s) => s.remindRecurringBillsH1);
  const remindBudget80Pct = usePreferencesStore((s) => s.remindBudget80Pct);
  const remindCreditDueH3 = usePreferencesStore((s) => s.remindCreditDueH3);
  const showAmountInReminderNotif = usePreferencesStore((s) => s.showAmountInReminderNotif);
  const setHasCompletedOnboarding = usePreferencesStore((s) => s.setHasCompletedOnboarding);
  const setReminderPromptDismissed = usePreferencesStore((s) => s.setReminderPromptDismissed);

  const [showPermissionSheet, setShowPermissionSheet] = useState(false);

  const billsQuery = useBillsQuery(activeWorkspaceId);
  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const budgetsQuery = useBudgetsQuery(
    activeWorkspaceId,
    getPaydayCycleBounds({
      referenceIsoUtc: new Date().toISOString(),
      paydayDay: workspaces[0]?.paydayDay ?? 1,
    }).cycleKey,
  );
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);

  const copy = getUiCopy(locale);
  const isSignedIn = user.id !== 'offline-local-user' && Boolean(user.email);

  async function openNotificationGateOrHome() {
    void triggerHaptic('medium');
    const alreadyGranted = await getReminderNotificationPermissionGranted();
    if (alreadyGranted) {
      unlock();
      setReminderPromptDismissed(true);
      setHasCompletedOnboarding(true);
      router.replace('/(tabs)');
      return;
    }
    setShowPermissionSheet(true);
  }

  async function finalizeWithPermission(allow: boolean) {
    if (allow) {
      const granted = await requestReminderNotificationPermission();
      if (granted) {
        const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
        const cycleBounds = getPaydayCycleBounds({
          referenceIsoUtc: new Date().toISOString(),
          paydayDay: activeWs?.paydayDay ?? 1,
        });
        const catMap = new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name]));
        await syncScheduledReminders({
          referenceIsoUtc: new Date().toISOString(),
          cycleKey: cycleBounds.cycleKey,
          cycleStartDate: cycleBounds.startDate,
          cycleEndDate: cycleBounds.endDate,
          locale,
          tonePersona,
          remindRecurringBillsH1,
          remindBudget80Pct,
          remindCreditDueH3,
          remindDebts: true,
          remindInvestments: true,
          remindWeeklySummary: true,
          showAmountInReminderNotif,
          bills: (billsQuery.data ?? []).map((b) => ({
            id: b.id,
            name: b.name,
            amountMinor: b.amountMinor,
            nextDueDate: b.nextDueDate,
            isActive: Boolean(b.isActive),
          })),
          wallets: (walletsQuery.data ?? []).map((w) => ({
            id: w.id,
            name: w.name,
            type: w.type as
              | 'cash'
              | 'bank'
              | 'e_wallet'
              | 'credit_card'
              | 'paylater'
              | 'e_money'
              | 'investment',
            currencyCode: w.currencyCode,
            cachedBalanceMinor: w.cachedBalanceMinor,
            dueDay: w.dueDay,
            isArchived: Boolean(w.isArchived),
            deletedAt: w.deletedAt,
          })),
          budgets: (budgetsQuery.data ?? []).map((b) => ({
            id: b.id,
            categoryId: b.categoryId,
            categoryName: b.categoryId ? (catMap.get(b.categoryId) ?? 'Category') : 'All Expenses',
            limitMinor: b.limitMinor,
            alertThresholdPct: b.alertThresholdPct,
          })),
          transactions: (transactionsQuery.data ?? []).map((t) => ({
            type: t.type,
            categoryId: t.categoryId,
            baseAmountMinor: t.baseAmountMinor,
            occurredAt: t.occurredAt,
            deletedAt: t.deletedAt,
          })),
        }).catch(() => {});
      }
    }
    unlock();
    setShowPermissionSheet(false);
    setReminderPromptDismissed(true);
    setHasCompletedOnboarding(true);
    router.replace('/(tabs)');
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: darkTheme.bg }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerBlock}>
          <Text style={[styles.title, { color: darkTheme.textPrimary }]}>
            {copy.onboarding.securityTitle}
          </Text>
          <Text style={[styles.subtitle, { color: darkTheme.textSecondary }]}>
            {copy.onboarding.securitySubtitle}
          </Text>
        </View>

        <View style={styles.cardList}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void triggerHaptic('light');
              router.push('/(auth)/login');
            }}
            style={[
              styles.optionCard,
              {
                backgroundColor: darkTheme.surface,
                borderColor: isSignedIn ? darkTheme.accent : darkTheme.borderSubtle,
                borderRadius: radii.card,
              },
            ]}
          >
            <View
              style={[
                styles.iconPill,
                { backgroundColor: darkTheme.surfaceElevated, borderRadius: radii.full },
              ]}
            >
              <Cloud size={20} color={darkTheme.accent} strokeWidth={1.75} />
            </View>
            <View style={styles.optionCopy}>
              <Text style={[styles.optionTitle, { color: darkTheme.textPrimary }]}>
                {copy.onboarding.signInCloud}
              </Text>
              <Text style={[styles.optionDesc, { color: darkTheme.textSecondary }]}>
                {isSignedIn ? user.email : 'Supabase Email atau Google Sign-In'}
              </Text>
            </View>
            {isSignedIn ? (
              <CheckCircle2 size={20} color={darkTheme.income} strokeWidth={2} />
            ) : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void triggerHaptic('light');
              router.push(
                hasConfiguredPin
                  ? { pathname: '/(auth)/pin-lock', params: { mode: 'manage' } }
                  : '/(auth)/pin-lock',
              );
            }}
            style={[
              styles.optionCard,
              {
                backgroundColor: darkTheme.surface,
                borderColor: hasConfiguredPin ? darkTheme.accent : darkTheme.borderSubtle,
                borderRadius: radii.card,
              },
            ]}
          >
            <View
              style={[
                styles.iconPill,
                { backgroundColor: darkTheme.surfaceElevated, borderRadius: radii.full },
              ]}
            >
              <KeyRound size={20} color={darkTheme.accent} strokeWidth={1.75} />
            </View>
            <View style={styles.optionCopy}>
              <Text style={[styles.optionTitle, { color: darkTheme.textPrimary }]}>
                {copy.onboarding.setupPinNow}
              </Text>
              <Text style={[styles.optionDesc, { color: darkTheme.textSecondary }]}>
                {hasConfiguredPin
                  ? 'PIN 6-digit aktif'
                  : 'Kunci layar lokal dan sidik jari perangkat'}
              </Text>
            </View>
            {hasConfiguredPin ? (
              <CheckCircle2 size={20} color={darkTheme.income} strokeWidth={2} />
            ) : null}
          </Pressable>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          onPress={() => void openNotificationGateOrHome()}
          style={({ pressed }) => [
            styles.primaryBtn,
            {
              backgroundColor: darkTheme.accent,
              borderRadius: radii.full,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <Text style={[styles.primaryBtnText, { color: darkTheme.onAccent }]}>
            {isSignedIn || hasConfiguredPin ? copy.common.next : copy.onboarding.continueOffline}
          </Text>
        </Pressable>
      </View>

      <ReminderOptInModal
        visible={showPermissionSheet}
        onAllowNotifications={() => void finalizeWithPermission(true)}
        onDismiss={() => void finalizeWithPermission(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  headerBlock: {
    gap: 8,
  },
  title: {
    fontFamily: 'Sora_700Bold',
    fontSize: 24,
  },
  subtitle: {
    fontFamily: 'Sora_400Regular',
    fontSize: 14,
    lineHeight: 21,
  },
  cardList: {
    gap: spacing.sm,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1.5,
    padding: spacing.md,
    minHeight: 76,
  },
  iconPill: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionCopy: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 15,
  },
  optionDesc: {
    fontFamily: 'Sora_400Regular',
    fontSize: 13,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  primaryBtnText: {
    fontFamily: 'Sora_700Bold',
    fontSize: 16,
  },
});
