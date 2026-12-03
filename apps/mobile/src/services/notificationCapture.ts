import {
  formatMoney,
  type IncomingAndroidNotification,
  matchAutoCategoryRule,
  parseAndroidNotification,
} from '@kirafin/core';
import * as Notifications from 'expo-notifications';
import {
  drainNativeQueuedNotifications,
  type NotificationCaptureMode,
  syncNativeListenerConfig,
} from '../../modules/kirafin-notif-listener/src';
import { mobileRepository } from '../db/repository';
import { useCaptureStore } from '../stores';

export async function syncNotificationSettingsToNative(params: {
  workspaceId: string;
  enabled: boolean;
  mode: NotificationCaptureMode;
}): Promise<void> {
  const rules = mobileRepository.listNotificationRules(params.workspaceId);
  const packages = Array.from(
    new Set(rules.filter((r) => r.isEnabled && !r.deletedAt).map((r) => r.packageName)),
  );
  await syncNativeListenerConfig({
    enabled: params.enabled,
    mode: params.mode,
    allowedPackages: packages,
  });
}

async function postUndoNotification(txId: string, summary: string): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Kirafin auto-logged transaction',
        body: `${summary}. Tap to review or undo in Kirafin.`,
        data: { undoTransactionId: txId },
      },
      trigger: null,
    });
  } catch {
    // Local notification scheduling is best-effort when permissions are not granted.
  }
}

export async function processNotificationEvents(params: {
  workspaceId: string;
  userId: string;
  mode: NotificationCaptureMode;
  events: readonly IncomingAndroidNotification[];
}): Promise<{ autoSavedCount: number; draftQueuedCount: number; ignoredCount: number }> {
  const rules = mobileRepository.listNotificationRules(params.workspaceId);
  const categoryRules = mobileRepository.listAutoCategoryRules(params.workspaceId);
  const wallets = mobileRepository.listWallets({
    workspaceId: params.workspaceId,
    role: 'admin',
    userId: params.userId,
  });
  const fallbackWalletId = wallets[0]?.id ?? null;

  let autoSavedCount = 0;
  let draftQueuedCount = 0;
  let ignoredCount = 0;

  for (const event of params.events) {
    const parsed = parseAndroidNotification(event, rules);
    if (!parsed) {
      ignoredCount += 1;
      continue;
    }

    const catMatch = matchAutoCategoryRule(
      `${parsed.merchantName ?? ''} ${parsed.rawBody}`,
      categoryRules,
    );
    const targetWalletId = parsed.matchedWalletId ?? fallbackWalletId;

    if (params.mode === 'auto_save' && targetWalletId) {
      const duplicate = mobileRepository.findTransactionByDedupeHash(
        params.workspaceId,
        parsed.dedupeHash,
      );
      if (duplicate) {
        ignoredCount += 1;
        continue;
      }

      const tx = mobileRepository.recordTransactionWithOutbox({
        workspaceId: params.workspaceId,
        walletId: targetWalletId,
        categoryId: catMatch?.categoryId ?? null,
        type: parsed.txType,
        amountMinor: parsed.amountMinor,
        occurredAt: parsed.receivedAtIso,
        merchantName: parsed.merchantName ?? parsed.providerName,
        note: `Captured from ${parsed.providerName}`,
        source: 'notification_auto',
        dedupeHash: parsed.dedupeHash,
        createdBy: params.userId,
      });

      const summary = `${parsed.providerName}: ${formatMoney(parsed.amountMinor, 'IDR')}${
        parsed.merchantName ? ` (${parsed.merchantName})` : ''
      }`;
      useCaptureStore.getState().setLastAutoSaved({
        transactionId: tx.id,
        summary,
      });
      await postUndoNotification(tx.id, summary);
      autoSavedCount += 1;
      continue;
    }

    const inserted = mobileRepository.savePendingNotificationDraft({
      workspaceId: params.workspaceId,
      packageName: parsed.packageName,
      rawTitle: parsed.rawTitle,
      rawBody: parsed.rawBody,
      parsedType: parsed.txType,
      parsedAmountMinor: parsed.amountMinor,
      parsedMerchant: parsed.merchantName ?? parsed.providerName,
      matchedWalletId: targetWalletId,
      suggestedCategoryId: catMatch?.categoryId ?? null,
      dedupeHash: parsed.dedupeHash,
      receivedAt: parsed.receivedAtIso,
    });
    if (inserted) {
      draftQueuedCount += 1;
    } else {
      ignoredCount += 1;
    }
  }

  return { autoSavedCount, draftQueuedCount, ignoredCount };
}

export async function drainAndProcessAndroidNotifications(params: {
  workspaceId: string;
  userId: string;
  mode: NotificationCaptureMode;
}): Promise<{ autoSavedCount: number; draftQueuedCount: number; ignoredCount: number }> {
  const events = await drainNativeQueuedNotifications();
  if (events.length === 0) {
    return { autoSavedCount: 0, draftQueuedCount: 0, ignoredCount: 0 };
  }
  return processNotificationEvents({ ...params, events });
}
