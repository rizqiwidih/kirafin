import { getPaydayCycleBounds, type WalletType } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SectionHeader } from '../../src/components/v2/Headers';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useBillsQuery,
  useBudgetsQuery,
  useCategoriesQuery,
  useDebtsQuery,
  useHoldingsQuery,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import {
  getReminderNotificationPermissionGranted,
  requestReminderNotificationPermission,
  syncScheduledReminders,
} from '../../src/services/reminderScheduler';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

export default function RemindersSettingsScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const workspaces = useSessionStore((s) => s.workspaces);
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const cycleBounds = getPaydayCycleBounds({
    referenceIsoUtc: new Date().toISOString(),
    paydayDay: activeWs?.paydayDay ?? 1,
    weekendShift: activeWs?.paydayWeekendShift ?? 'none',
  });

  const fxTickerEnabled = usePreferencesStore((s) => s.fxTickerEnabled);
  const setFxTickerEnabled = usePreferencesStore((s) => s.setFxTickerEnabled);
  const remindRecurringBillsH1 = usePreferencesStore((s) => s.remindRecurringBillsH1);
  const remindBudget80Pct = usePreferencesStore((s) => s.remindBudget80Pct);
  const remindCreditDueH3 = usePreferencesStore((s) => s.remindCreditDueH3);
  const remindDebts = usePreferencesStore((s) => s.remindDebts);
  const remindInvestments = usePreferencesStore((s) => s.remindInvestments);
  const remindWeeklySummary = usePreferencesStore((s) => s.remindWeeklySummary);
  const showAmountInReminderNotif = usePreferencesStore((s) => s.showAmountInReminderNotif);
  const resolvedLocale = usePreferencesStore((s) => s.resolvedLocale);
  const tonePersona = usePreferencesStore((s) => s.tonePersona);
  const setReminderSettings = usePreferencesStore((s) => s.setReminderSettings);

  const billsQuery = useBillsQuery(activeWorkspaceId);
  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const budgetsQuery = useBudgetsQuery(activeWorkspaceId, cycleBounds.cycleKey);
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const txQuery = useTransactionsQuery(activeWorkspaceId);
  const debtsQuery = useDebtsQuery(activeWorkspaceId);
  const holdingsQuery = useHoldingsQuery(activeWorkspaceId);

  const [permissionGranted, setPermissionGranted] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    void getReminderNotificationPermissionGranted().then(setPermissionGranted);
  }, []);

  async function handleEnableOrSync() {
    setStatusMessage(null);
    let granted = await getReminderNotificationPermissionGranted();
    if (!granted) {
      granted = await requestReminderNotificationPermission();
      setPermissionGranted(granted);
    }
    if (!granted) {
      setStatusMessage(
        'OS notification permission denied. Enable notifications in Android Settings.',
      );
      return;
    }

    const catMap = new Map((categoriesQuery.data ?? []).map((c) => [c.id, c.name]));
    const res = await syncScheduledReminders({
      referenceIsoUtc: new Date().toISOString(),
      cycleKey: cycleBounds.cycleKey,
      cycleStartDate: cycleBounds.startDate,
      cycleEndDate: cycleBounds.endDate,
      locale: resolvedLocale,
      tonePersona,
      remindRecurringBillsH1,
      remindBudget80Pct,
      remindCreditDueH3,
      remindDebts,
      remindInvestments,
      remindWeeklySummary,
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
        type: w.type as WalletType,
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
      debts: (debtsQuery.data ?? []).map((d) => ({
        id: d.id,
        personName: d.personName,
        remainingMinor: d.remainingMinor,
        dueDate: d.dueDate,
        kind: d.kind,
        isSettled: Boolean(d.isSettled),
      })),
      holdings: (holdingsQuery.data ?? []).map((h) => ({
        id: h.id,
        displayName: h.displayName,
        symbol: h.symbol,
      })),
      transactions: (txQuery.data ?? []).map((t) => ({
        type: t.type,
        categoryId: t.categoryId,
        baseAmountMinor: t.baseAmountMinor,
        occurredAt: t.occurredAt,
        deletedAt: t.deletedAt,
      })),
    });

    setStatusMessage(
      `Scheduled ${res.scheduledCount} local OS reminders using ${tonePersona} tone (${resolvedLocale.toUpperCase()}).`,
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={styles.content}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderRadius: radii.card,
          },
        ]}
      >
        <SectionHeader title="OS Due-Date Notifications" />
        <Text style={[styles.helper, { color: tokens.textSecondary }]}>
          Status: {permissionGranted ? 'OS Permission Granted' : 'Permission Not Granted Yet'}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleEnableOrSync()}
          style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.pill }]}
        >
          <Text style={[styles.btnText, { color: tokens.onAccent }]}>
            {permissionGranted ? 'Sync Scheduled Reminders Now' : 'Allow Notifications & Sync'}
          </Text>
        </Pressable>
        {statusMessage ? (
          <Text style={[styles.helper, { color: tokens.accentText }]}>{statusMessage}</Text>
        ) : null}
      </View>

      <View
        style={[
          styles.card,
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderRadius: radii.card,
          },
        ]}
      >
        <SectionHeader title="Reminder Types" />

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
              Recurring bills tomorrow (H-1)
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              Subscriptions and installments 1 day before due date.
            </Text>
          </View>
          <Switch
            value={remindRecurringBillsH1}
            onValueChange={(v) => setReminderSettings({ remindRecurringBillsH1: v })}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
              Budget reaching 80%
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              Fires at most once per cycle for each category budget.
            </Text>
          </View>
          <Switch
            value={remindBudget80Pct}
            onValueChange={(v) => setReminderSettings({ remindBudget80Pct: v })}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
              Credit card &amp; PayLater due (H-3)
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              Alerts 3 days prior to monthly statement due day.
            </Text>
          </View>
          <Switch
            value={remindCreditDueH3}
            onValueChange={(v) => setReminderSettings({ remindCreditDueH3: v })}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
              {resolvedLocale === 'id' ? 'Utang & piutang' : 'Debts & receivables'}
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {resolvedLocale === 'id'
                ? 'Pengingat H-1 dan saat sudah lewat jatuh tempo.'
                : 'H-1 and overdue reminders.'}
            </Text>
          </View>
          <Switch
            value={remindDebts}
            onValueChange={(v) => setReminderSettings({ remindDebts: v })}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
              {resolvedLocale === 'id' ? 'Investasi bulanan' : 'Monthly investments'}
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {resolvedLocale === 'id'
                ? 'Pengingat cek DCA setiap awal bulan.'
                : 'Monthly DCA review reminder.'}
            </Text>
          </View>
          <Switch
            value={remindInvestments}
            onValueChange={(v) => setReminderSettings({ remindInvestments: v })}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
              {resolvedLocale === 'id' ? 'Ringkasan mingguan' : 'Weekly summary'}
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              {resolvedLocale === 'id'
                ? 'Setiap Senin pagi, masuk dan keluar 7 hari terakhir.'
                : 'Every Monday morning, last 7 days in and out.'}
            </Text>
          </View>
          <Switch
            value={remindWeeklySummary}
            onValueChange={(v) => setReminderSettings({ remindWeeklySummary: v })}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
              Show amounts on lockscreen
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              Off by default so rupiah balances stay private in notifications.
            </Text>
          </View>
          <Switch
            value={showAmountInReminderNotif}
            onValueChange={(v) => setReminderSettings({ showAmountInReminderNotif: v })}
          />
        </View>
      </View>

      <View
        style={[
          styles.card,
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderRadius: radii.card,
          },
        ]}
      >
        <SectionHeader title="Home Display" />
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
              Show Home FX Rate Ticker
            </Text>
            <Text style={[styles.helper, { color: tokens.textSecondary }]}>
              Displays cached USD, JPY, AUD, KRW, CNY, SGD rates in the Home header.
            </Text>
          </View>
          <Switch value={fxTickerEnabled} onValueChange={setFxTickerEnabled} />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: 48 },
  card: { borderWidth: 1, padding: spacing.md, gap: spacing.sm },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  helper: { fontSize: 12 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  btnText: { fontSize: 14, fontWeight: '700' },
});
