import * as SecureStore from 'expo-secure-store';
import { WIDGET_SNAPSHOT_KEY } from './authSession';
import { formatWidgetSafeToSpend, type WidgetSnapshot } from './widgetFormat';

export { formatWidgetSafeToSpend, type WidgetSnapshot };

const DEFAULT_SNAPSHOT: WidgetSnapshot = {
  workspaceName: 'Kirafin',
  safeToSpendMinor: 0,
  currencyCode: 'IDR',
  daysRemaining: 30,
  isVisible: false,
  updatedAt: '',
};

export async function readWidgetSnapshot(): Promise<WidgetSnapshot> {
  try {
    const raw = await SecureStore.getItemAsync(WIDGET_SNAPSHOT_KEY);
    if (!raw) return DEFAULT_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<WidgetSnapshot>;
    return {
      workspaceName: parsed.workspaceName ?? 'Kirafin',
      safeToSpendMinor: typeof parsed.safeToSpendMinor === 'number' ? parsed.safeToSpendMinor : 0,
      currencyCode: parsed.currencyCode ?? 'IDR',
      daysRemaining: typeof parsed.daysRemaining === 'number' ? parsed.daysRemaining : 30,
      isVisible: Boolean(parsed.isVisible),
      updatedAt: parsed.updatedAt ?? '',
    };
  } catch {
    return DEFAULT_SNAPSHOT;
  }
}

export async function writeWidgetSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  try {
    await SecureStore.setItemAsync(WIDGET_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // SecureStore may be unavailable under unit test Node environments.
  }
}
