import type { IncomingAndroidNotification } from '@kirafin/core';
import { requireOptionalNativeModule } from 'expo-modules-core';

export type NotificationCaptureMode = 'auto_save' | 'draft_queue';

export interface InstalledApp {
  readonly packageName: string;
  readonly label: string;
  readonly isSystem: boolean;
}

export interface ListenerConfigPayload {
  readonly enabled: boolean;
  readonly mode: NotificationCaptureMode;
  readonly allowedPackages: readonly string[];
}

interface NativeKirafinNotifListenerModule {
  isNotificationAccessEnabled: () => Promise<boolean>;
  listInstalledApps: () => Promise<InstalledApp[]>;
  openNotificationAccessSettings: () => Promise<boolean>;
  setListenerConfig: (
    enabled: boolean,
    mode: NotificationCaptureMode,
    allowedPackages: string[],
  ) => Promise<void>;
  drainQueuedNotifications: () => Promise<IncomingAndroidNotification[]>;
}

const NativeBridge =
  requireOptionalNativeModule<NativeKirafinNotifListenerModule>('KirafinNotifListener');

export function isNativeNotificationModuleLinked(): boolean {
  return NativeBridge !== null;
}

export async function isNotificationAccessEnabled(): Promise<boolean> {
  if (!NativeBridge) return false;
  return NativeBridge.isNotificationAccessEnabled();
}

export async function listInstalledApps(): Promise<InstalledApp[]> {
  if (!NativeBridge) return [];
  return NativeBridge.listInstalledApps();
}

export async function openNotificationAccessSettings(): Promise<boolean> {
  if (!NativeBridge) return false;
  return NativeBridge.openNotificationAccessSettings();
}

export async function syncNativeListenerConfig(config: ListenerConfigPayload): Promise<void> {
  if (!NativeBridge) return;
  await NativeBridge.setListenerConfig(config.enabled, config.mode, [...config.allowedPackages]);
}

export async function drainNativeQueuedNotifications(): Promise<IncomingAndroidNotification[]> {
  if (!NativeBridge) return [];
  return NativeBridge.drainQueuedNotifications();
}
