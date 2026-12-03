import * as Notifications from 'expo-notifications';
import { type PlanScheduledRemindersInput, planScheduledReminders } from './reminderPlanner';

export { type PlanScheduledRemindersInput, planScheduledReminders } from './reminderPlanner';

const REMINDER_PREFIX = 'kirafin-reminder-';

export async function getReminderNotificationPermissionGranted(): Promise<boolean> {
  try {
    const perm = await Notifications.getPermissionsAsync();
    return perm.status === 'granted';
  } catch {
    return false;
  }
}

export async function requestReminderNotificationPermission(): Promise<boolean> {
  try {
    const res = await Notifications.requestPermissionsAsync();
    return res.status === 'granted';
  } catch {
    return false;
  }
}

export async function syncScheduledReminders(
  input: PlanScheduledRemindersInput,
): Promise<{ scheduledCount: number; granted: boolean; triggeredAlertKeys: string[] }> {
  const granted = await getReminderNotificationPermissionGranted();
  if (!granted) {
    return { scheduledCount: 0, granted: false, triggeredAlertKeys: [] };
  }

  const existing = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of existing) {
    if (item.identifier.startsWith(REMINDER_PREFIX)) {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }

  const items = planScheduledReminders(input);
  const triggeredAlertKeys: string[] = [];

  for (const item of items) {
    const triggerMs = Math.max(Date.now() + 2_000, Date.parse(item.fireAtIso));
    await Notifications.scheduleNotificationAsync({
      identifier: item.identifier,
      content: {
        title: item.title,
        body: item.body,
        data: { triggerType: item.triggerType },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(triggerMs),
      },
    });
    if (item.cycleAlertKey) {
      triggeredAlertKeys.push(item.cycleAlertKey);
    }
  }

  return { scheduledCount: items.length, granted: true, triggeredAlertKeys };
}
