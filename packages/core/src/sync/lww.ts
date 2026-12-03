export interface LwwComparable {
  readonly updatedAt: string;
  readonly updatedByDeviceId: string;
}

// Resolves Last-Write-Wins deterministically by UTC timestamp then device ID tie-breaker.
export function shouldAcceptIncomingRecord(
  local: LwwComparable | null | undefined,
  incoming: LwwComparable,
): boolean {
  if (!local) return true;
  const localMs = Date.parse(local.updatedAt);
  const incomingMs = Date.parse(incoming.updatedAt);
  if (Number.isNaN(incomingMs)) return false;
  if (Number.isNaN(localMs)) return true;
  if (incomingMs > localMs) return true;
  if (incomingMs < localMs) return false;
  return incoming.updatedByDeviceId >= local.updatedByDeviceId;
}

export function camelToSnakeKey(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

export function snakeToCamelKey(key: string): string {
  return key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

export function mapRecordToSnakeCase(record: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    out[camelToSnakeKey(key)] = value;
  }
  return out;
}

export function mapRecordToCamelCase(record: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    out[snakeToCamelKey(key)] = value;
  }
  return out;
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateInviteCode(length = 6): string {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < length; i += 1) {
    const idx = (bytes[i] ?? 0) % INVITE_ALPHABET.length;
    suffix += INVITE_ALPHABET[idx] ?? 'X';
  }
  return `KRF-${suffix}`;
}
