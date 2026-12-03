const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_PATTERN = /(?:\+62|62|0)8[1-9][0-9-]{7,12}/g;
const LONG_DIGITS_PATTERN = /\b\d[\d -]{8,18}\d\b/g;

export function redactPiiText(rawText: string): string {
  return rawText
    .replace(EMAIL_PATTERN, '[REDACTED]')
    .replace(PHONE_PATTERN, '[REDACTED]')
    .replace(LONG_DIGITS_PATTERN, '[REDACTED]');
}

const SENSITIVE_SNAPSHOT_KEYS = new Set([
  'account_number',
  'account_numbers',
  'raw_notes',
  'notes',
  'merchant_addresses',
  'merchant_address',
  'debt_person_names',
  'person_names',
  'phone',
  'email',
]);

export function redactContextSnapshot(
  snapshot: Record<string, unknown>,
  privacyMode: boolean,
): Record<string, unknown> {
  if (!privacyMode) {
    return snapshot;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(snapshot)) {
    if (SENSITIVE_SNAPSHOT_KEYS.has(key)) {
      continue;
    }
    if (typeof value === 'string') {
      sanitized[key] = redactPiiText(value);
      continue;
    }
    if (Array.isArray(value)) {
      sanitized[key] = value.map((item) => {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          return redactContextSnapshot(item as Record<string, unknown>, true);
        }
        return typeof item === 'string' ? redactPiiText(item) : item;
      });
      continue;
    }
    if (value && typeof value === 'object') {
      sanitized[key] = redactContextSnapshot(value as Record<string, unknown>, true);
      continue;
    }
    sanitized[key] = value;
  }
  return sanitized;
}

export function sanitizeReceiptPayloadForAi(
  payload: { readonly ocr_text?: string | null; readonly image_base64?: string | null } | undefined,
  privacyMode: boolean,
): { readonly ocr_text: string | null; readonly image_base64: string | null } {
  if (!payload) {
    return { ocr_text: null, image_base64: null };
  }
  if (!privacyMode) {
    return {
      ocr_text: payload.ocr_text ?? null,
      image_base64: payload.image_base64 ?? null,
    };
  }
  return {
    ocr_text: payload.ocr_text ? redactPiiText(payload.ocr_text) : null,
    image_base64: null,
  };
}
