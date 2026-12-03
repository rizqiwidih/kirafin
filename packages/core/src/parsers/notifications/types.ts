import type { TxType } from '../../types/domain';

export interface NotificationRuleSpec {
  readonly id: string;
  readonly packageName: string;
  readonly packageAliases?: readonly string[];
  readonly providerName: string;
  readonly defaultWalletId?: string | null;
  readonly txType: TxType;
  readonly amountRegex: string;
  readonly merchantRegex?: string | null;
  readonly includeKeywords: readonly string[];
  readonly excludeKeywords: readonly string[];
  readonly isBuiltin: boolean;
  readonly isEnabled: boolean;
  readonly deletedAt?: string | null;
}

export interface IncomingAndroidNotification {
  readonly packageName: string;
  readonly title: string;
  readonly body: string;
  readonly receivedAtIso: string;
}

export interface ParsedNotificationTransaction {
  readonly ruleId: string;
  readonly providerName: string;
  readonly packageName: string;
  readonly txType: TxType;
  readonly amountMinor: number;
  readonly currencyCode: 'IDR';
  readonly merchantName: string | null;
  readonly matchedWalletId: string | null;
  readonly receivedAtIso: string;
  readonly dedupeHash: string;
  readonly rawTitle: string;
  readonly rawBody: string;
}
