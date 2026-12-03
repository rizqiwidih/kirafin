import { isSafeUserRegex } from '../../rules/autoCategory';
import { BUILTIN_INDONESIAN_NOTIFICATION_RULES } from './builtinRules';
import type {
  IncomingAndroidNotification,
  NotificationRuleSpec,
  ParsedNotificationTransaction,
} from './types';

export function parseIndonesianCurrencyAmount(rawNumberText: string): number | null {
  const cleaned = rawNumberText
    .trim()
    .replace(/[RpIDRidr\s]/g, '')
    .replace(/,-$/g, '');
  if (!cleaned) {
    return null;
  }

  // Strip trailing .00 or ,00 decimals because IDR is zero-decimal in minor units.
  const withoutCents = cleaned.replace(/[.,]00$/, '');
  const digitsOnly = withoutCents.replace(/[^0-9]/g, '');
  if (!digitsOnly) {
    return null;
  }

  const parsed = Number.parseInt(digitsOnly, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export function computeNotificationDedupeHash(
  packageName: string,
  title: string,
  body: string,
  receivedAtIso: string,
): string {
  // Bucket timestamp by minute so duplicate Android notification reposts share the same dedupe hash.
  const minuteBucket = receivedAtIso.slice(0, 16);
  const canonical = `${packageName.trim().toLowerCase()}|${title.trim().toLowerCase()}|${body.trim().toLowerCase()}|${minuteBucket}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i += 1) {
    const code = canonical.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `notif_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function matchesPackage(rule: NotificationRuleSpec, packageName: string): boolean {
  const target = packageName.trim().toLowerCase();
  if (rule.packageName.trim().toLowerCase() === target) {
    return true;
  }
  return (rule.packageAliases ?? []).some((alias) => alias.trim().toLowerCase() === target);
}

function cleanMerchantSegment(raw: string): string | null {
  const trimmed = raw
    .replace(
      /\s+(?:sebesar|senilai|pada|tanggal|tgl|jam|berhasil|sukses|ref|no\.?|nominal)\b.*$/i,
      '',
    )
    .replace(/[.,;:!?]+$/, '')
    .trim();
  return trimmed.length >= 2 ? trimmed.slice(0, 60) : null;
}

export function parseAndroidNotification(
  notification: IncomingAndroidNotification,
  rules: readonly NotificationRuleSpec[] = BUILTIN_INDONESIAN_NOTIFICATION_RULES,
): ParsedNotificationTransaction | null {
  const combined = `${notification.title}\n${notification.body}`.trim();
  if (!combined) {
    return null;
  }
  const lowerCombined = combined.toLowerCase();

  // Evaluate custom user rules before built-in presets so admins can override defaults cleanly.
  const orderedRules = rules
    .filter((r) => r.isEnabled && !r.deletedAt && matchesPackage(r, notification.packageName))
    .slice()
    .sort((a, b) => Number(a.isBuiltin) - Number(b.isBuiltin));

  for (const rule of orderedRules) {
    const excluded = rule.excludeKeywords.some((kw) => {
      const normalizedKw = kw.trim().toLowerCase();
      return normalizedKw.length > 0 && lowerCombined.includes(normalizedKw);
    });
    if (excluded) {
      continue;
    }

    if (rule.includeKeywords.length > 0) {
      const hasIncluded = rule.includeKeywords.some((kw) => {
        const normalizedKw = kw.trim().toLowerCase();
        return normalizedKw.length > 0 && lowerCombined.includes(normalizedKw);
      });
      if (!hasIncluded) {
        continue;
      }
    }

    if (!isSafeUserRegex(rule.amountRegex)) {
      continue;
    }

    const amountMatch = new RegExp(rule.amountRegex, 'i').exec(combined);
    const capturedAmount = amountMatch?.[1] ?? amountMatch?.[0];
    if (!capturedAmount) {
      continue;
    }

    const amountMinor = parseIndonesianCurrencyAmount(capturedAmount);
    if (!amountMinor) {
      continue;
    }

    let merchantName: string | null = null;
    if (rule.merchantRegex && isSafeUserRegex(rule.merchantRegex)) {
      const merchantMatch = new RegExp(rule.merchantRegex, 'i').exec(combined);
      const rawMerchant = merchantMatch?.[1] ?? merchantMatch?.[0];
      if (rawMerchant) {
        merchantName = cleanMerchantSegment(rawMerchant);
      }
    }

    return {
      ruleId: rule.id,
      providerName: rule.providerName,
      packageName: notification.packageName,
      txType: rule.txType,
      amountMinor,
      currencyCode: 'IDR',
      merchantName,
      matchedWalletId: rule.defaultWalletId ?? null,
      receivedAtIso: notification.receivedAtIso,
      dedupeHash: computeNotificationDedupeHash(
        notification.packageName,
        notification.title,
        notification.body,
        notification.receivedAtIso,
      ),
      rawTitle: notification.title,
      rawBody: notification.body,
    };
  }

  return null;
}
