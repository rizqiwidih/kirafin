import {
  formatMoney,
  INDONESIAN_WALLET_PRESETS,
  type IncomingAndroidNotification,
  matchAutoCategoryRule,
  matchInternalTransfers,
  parseAndroidNotification,
  type TxType,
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
  const pkgSet = new Set<string>();
  for (const rule of rules) {
    if (!rule.isEnabled || rule.deletedAt) continue;
    pkgSet.add(rule.packageName);
    for (const alias of rule.packageAliases ?? []) {
      pkgSet.add(alias);
    }
  }
  // Explicit app-picker choices override provider-rule defaults.
  const appSettings = mobileRepository.listNotificationAppSettings(params.workspaceId);
  for (const app of appSettings) {
    if (app.isEnabled) pkgSet.add(app.packageName);
    else pkgSet.delete(app.packageName);
  }
  await syncNativeListenerConfig({
    enabled: params.enabled,
    mode: params.mode,
    allowedPackages: Array.from(pkgSet),
  });
}

function normalizeKey(value: string | null | undefined): string {
  return (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function resolveOrAutoCreateWalletId(params: {
  workspaceId: string;
  userId: string;
  providerName: string;
  explicitWalletId: string | null;
}): string | null {
  const wallets = mobileRepository.listWallets({
    workspaceId: params.workspaceId,
    role: 'owner',
    userId: params.userId,
  });

  if (params.explicitWalletId && wallets.some((w) => w.id === params.explicitWalletId)) {
    return params.explicitWalletId;
  }

  const providerNorm = normalizeKey(params.providerName);
  const preset = INDONESIAN_WALLET_PRESETS.find(
    (p) =>
      normalizeKey(p.institutionCode) === providerNorm ||
      normalizeKey(p.label).includes(providerNorm) ||
      providerNorm.includes(normalizeKey(p.institutionCode)),
  );

  const matched = wallets.find((w) => {
    const wInst = normalizeKey(w.institutionCode);
    const wName = normalizeKey(w.name);
    if (
      wInst &&
      (wInst === providerNorm || (preset && wInst === normalizeKey(preset.institutionCode)))
    ) {
      return true;
    }
    return Boolean(providerNorm && (wName === providerNorm || wName.includes(providerNorm)));
  });

  if (matched) {
    mobileRepository.setProviderNotificationPreferences({
      workspaceId: params.workspaceId,
      providerName: params.providerName,
      defaultWalletId: matched.id,
    });
    return matched.id;
  }

  if (preset) {
    const created = mobileRepository.createWallet({
      workspaceId: params.workspaceId,
      name: params.providerName,
      type: preset.walletType,
      openingBalanceMinor: 0,
      currencyCode: 'IDR',
      institutionCode: preset.institutionCode,
      colorToken: preset.colorToken,
      iconKey: preset.iconKey,
    });
    mobileRepository.setProviderNotificationPreferences({
      workspaceId: params.workspaceId,
      providerName: params.providerName,
      defaultWalletId: created.id,
    });
    return created.id;
  }

  return wallets[0]?.id ?? null;
}

async function postUndoNotification(txId: string, summary: string): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Transaksi dicatat otomatis',
        body: `${summary}. Ketuk untuk tinjau di Kirafin.`,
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

  let autoSavedCount = 0;
  let draftQueuedCount = 0;
  let ignoredCount = 0;

  for (const event of params.events) {
    const parsed = parseAndroidNotification(event, rules);
    if (!parsed) {
      const hasProviderRule = rules.some(
        (rule) =>
          !rule.deletedAt &&
          (rule.packageName === event.packageName ||
            (rule.packageAliases ?? []).includes(event.packageName)),
      );
      if (!hasProviderRule && params.mode === 'draft_queue') {
        const insertedRaw = mobileRepository.saveRawNotificationDraft({
          workspaceId: params.workspaceId,
          packageName: event.packageName,
          appLabel: event.packageName,
          title: event.title,
          body: event.body,
          dedupeHash: `${event.packageName}:${event.receivedAtIso}:${event.title}:${event.body}`,
          receivedAt: event.receivedAtIso,
        });
        if (insertedRaw) draftQueuedCount += 1;
        else ignoredCount += 1;
      } else {
        ignoredCount += 1;
      }
      continue;
    }

    const catMatch = matchAutoCategoryRule(
      `${parsed.merchantName ?? ''} ${parsed.rawBody}`,
      categoryRules,
    );
    const targetWalletId = resolveOrAutoCreateWalletId({
      workspaceId: params.workspaceId,
      userId: params.userId,
      providerName: parsed.providerName,
      explicitWalletId: parsed.matchedWalletId,
    });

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
        note: `Otomatis dari notifikasi ${parsed.providerName}`,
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

  if (autoSavedCount > 0) {
    const recent = mobileRepository.listTransactions({
      workspaceId: params.workspaceId,
      role: 'owner',
      userId: params.userId,
      limit: 60,
    });
    const matches = matchInternalTransfers(
      recent.map((t) => ({
        id: t.id,
        workspaceId: t.workspaceId,
        walletId: t.walletId,
        type: t.type as TxType,
        baseAmountMinor: t.baseAmountMinor,
        occurredAt: t.occurredAt,
        transferGroupId: t.transferGroupId,
        deletedAt: t.deletedAt,
      })),
    );
    for (const pair of matches) {
      mobileRepository.mergeTransferPairWithOutbox({
        workspaceId: params.workspaceId,
        outflowTxId: pair.outflowTxId,
        inflowTxId: pair.inflowTxId,
        sourceWalletId: pair.sourceWalletId,
        targetWalletId: pair.targetWalletId,
        transferAmountMinor: pair.transferAmountMinor,
        impliedFeeMinor: pair.impliedFeeMinor,
      });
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
