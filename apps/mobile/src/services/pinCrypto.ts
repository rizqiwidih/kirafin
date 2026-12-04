import { pbkdf2, pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { nativeDerivePbkdf2Sha256Hex } from '../../modules/kirafin-crypto/src';

export const PIN_LENGTH = 6;
export const PIN_PBKDF2_ITERATIONS = 100_000;
export const PIN_SALT_BYTES = 16;

export interface StoredPinPayload {
  readonly version: 1;
  readonly iterations: number;
  readonly saltHex: string;
  readonly hashHex: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    throw new Error('Invalid hex string');
  }
  const result = new Uint8Array(hex.length / 2);
  for (let i = 0; i < result.length; i += 1) {
    result[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return result;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export function hashPinWithSalt(
  pin: string,
  saltBytes?: Uint8Array,
  iterations: number = PIN_PBKDF2_ITERATIONS,
): StoredPinPayload {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be exactly 6 numeric digits');
  }
  const salt = saltBytes ?? globalThis.crypto.getRandomValues(new Uint8Array(PIN_SALT_BYTES));
  const pinBytes = new TextEncoder().encode(pin);
  const derived = pbkdf2(sha256, pinBytes, salt, { c: iterations, dkLen: 32 });
  return {
    version: 1,
    iterations,
    saltHex: bytesToHex(salt),
    hashHex: bytesToHex(derived),
  };
}

export function verifyPinAgainstPayload(pin: string, payload: StoredPinPayload): boolean {
  if (!isValidPinFormat(pin)) {
    return false;
  }
  const salt = hexToBytes(payload.saltHex);
  const expected = hexToBytes(payload.hashHex);
  const pinBytes = new TextEncoder().encode(pin);
  const actual = pbkdf2(sha256, pinBytes, salt, { c: payload.iterations, dkLen: expected.length });
  return constantTimeEqual(actual, expected);
}

export async function hashPinWithSaltAsync(
  pin: string,
  saltBytes?: Uint8Array,
  iterations: number = PIN_PBKDF2_ITERATIONS,
): Promise<StoredPinPayload> {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be exactly 6 numeric digits');
  }
  const salt = saltBytes ?? globalThis.crypto.getRandomValues(new Uint8Array(PIN_SALT_BYTES));
  const saltHex = bytesToHex(salt);
  const nativeHex = await nativeDerivePbkdf2Sha256Hex(pin, saltHex, iterations, 32);
  if (nativeHex) {
    return {
      version: 1,
      iterations,
      saltHex,
      hashHex: nativeHex,
    };
  }
  const pinBytes = new TextEncoder().encode(pin);
  const derived = await pbkdf2Async(sha256, pinBytes, salt, {
    c: iterations,
    dkLen: 32,
    asyncTick: 10,
  });
  return {
    version: 1,
    iterations,
    saltHex,
    hashHex: bytesToHex(derived),
  };
}

export async function verifyPinAgainstPayloadAsync(
  pin: string,
  payload: StoredPinPayload,
): Promise<boolean> {
  if (!isValidPinFormat(pin)) {
    return false;
  }
  const expected = hexToBytes(payload.hashHex);
  const nativeHex = await nativeDerivePbkdf2Sha256Hex(
    pin,
    payload.saltHex,
    payload.iterations,
    expected.length,
  );
  if (nativeHex) {
    return constantTimeEqual(hexToBytes(nativeHex), expected);
  }
  const salt = hexToBytes(payload.saltHex);
  const pinBytes = new TextEncoder().encode(pin);
  const actual = await pbkdf2Async(sha256, pinBytes, salt, {
    c: payload.iterations,
    dkLen: expected.length,
    asyncTick: 10,
  });
  return constantTimeEqual(actual, expected);
}

// Progressive cooldowns per SECURITY.md: 5 -> 30s, 6 -> 2m, 7 -> 10m, 8+ -> full re-auth.
export function computeProgressiveLockoutMs(failedAttempts: number): {
  readonly cooldownMs: number;
  readonly requiresFullReauth: boolean;
} {
  if (failedAttempts < 5) {
    return { cooldownMs: 0, requiresFullReauth: false };
  }
  if (failedAttempts === 5) {
    return { cooldownMs: 30_000, requiresFullReauth: false };
  }
  if (failedAttempts === 6) {
    return { cooldownMs: 120_000, requiresFullReauth: false };
  }
  if (failedAttempts === 7) {
    return { cooldownMs: 600_000, requiresFullReauth: false };
  }
  return { cooldownMs: 600_000, requiresFullReauth: true };
}
