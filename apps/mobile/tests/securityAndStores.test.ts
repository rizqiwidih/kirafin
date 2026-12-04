import { describe, expect, it } from 'vitest';
import { installCryptoPolyfillOn } from '../src/polyfills/cryptoHelper';
import {
  computeProgressiveLockoutMs,
  hashPinWithSalt,
  hashPinWithSaltAsync,
  isValidPinFormat,
  verifyPinAgainstPayload,
  verifyPinAgainstPayloadAsync,
} from '../src/services/pinCrypto';
import {
  getNicknameInitials,
  useLockStore,
  usePreferencesStore,
  usePrivacyStore,
} from '../src/stores';

describe('@kirafin/mobile PIN PBKDF2 hashing and progressive lockout', () => {
  it('validates 6-digit format and hashes/verifies salted PBKDF2-SHA256 PINs (sync and async)', async () => {
    expect(isValidPinFormat('123456')).toBe(true);
    expect(isValidPinFormat('12345')).toBe(false);
    expect(isValidPinFormat('12ab56')).toBe(false);

    const defaultPayload = hashPinWithSalt('654321', new Uint8Array(16).fill(7));
    expect(defaultPayload.iterations).toBe(100_000);
    expect(verifyPinAgainstPayload('654321', defaultPayload)).toBe(true);
    expect(verifyPinAgainstPayload('111111', defaultPayload)).toBe(false);

    const asyncPayload = await hashPinWithSaltAsync('246810', new Uint8Array(16).fill(9), 1_000);
    expect(asyncPayload.iterations).toBe(1_000);
    expect(await verifyPinAgainstPayloadAsync('246810', asyncPayload)).toBe(true);
    expect(await verifyPinAgainstPayloadAsync('000000', asyncPayload)).toBe(false);
  });

  it('enforces progressive lockout cooldowns after 5 failed attempts', () => {
    expect(computeProgressiveLockoutMs(4)).toEqual({ cooldownMs: 0, requiresFullReauth: false });
    expect(computeProgressiveLockoutMs(5)).toEqual({
      cooldownMs: 30_000,
      requiresFullReauth: false,
    });
    expect(computeProgressiveLockoutMs(6)).toEqual({
      cooldownMs: 120_000,
      requiresFullReauth: false,
    });
    expect(computeProgressiveLockoutMs(7)).toEqual({
      cooldownMs: 600_000,
      requiresFullReauth: false,
    });
    expect(computeProgressiveLockoutMs(8)).toEqual({
      cooldownMs: 600_000,
      requiresFullReauth: true,
    });
  });

  it('defaults balance visibility to masked and locks on background timeout', () => {
    expect(usePrivacyStore.getState().isBalanceVisible).toBe(false);
    usePrivacyStore.getState().toggleBalanceVisibility();
    expect(usePrivacyStore.getState().isBalanceVisible).toBe(true);
    usePrivacyStore.getState().hideBalance();
    expect(usePrivacyStore.getState().isBalanceVisible).toBe(false);

    const lockStore = useLockStore.getState();
    lockStore.resetLockState();
    lockStore.setPinConfigured(true);
    lockStore.setLockTimeoutSeconds(60);
    lockStore.markBackgrounded(1_000);
    expect(lockStore.evaluateResumeLock(30_000)).toBe(false);
    lockStore.markBackgrounded(1_000);
    expect(lockStore.evaluateResumeLock(70_000)).toBe(true);
  });

  it('installs getRandomValues and randomUUID when Hermes crypto global is undefined', () => {
    const mockGlobal: {
      crypto?: Partial<{
        getRandomValues: <T extends ArrayBufferView>(array: T) => T;
        randomUUID: () => string;
      }>;
    } = {};

    installCryptoPolyfillOn(mockGlobal, {
      getRandomValues: (arr) => {
        const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
        bytes.fill(0xab);
        return arr;
      },
      randomUUID: () => '00000000-0000-4000-8000-000000000001',
    });

    const sample = new Uint8Array(4);
    mockGlobal.crypto?.getRandomValues?.(sample);
    expect(Array.from(sample)).toEqual([0xab, 0xab, 0xab, 0xab]);
    expect(mockGlobal.crypto?.randomUUID?.()).toBe('00000000-0000-4000-8000-000000000001');
  });

  it('defaults themeMode to light, hasCompletedOnboarding to false, and derives avatar initials', () => {
    const prefs = usePreferencesStore.getState();
    expect(prefs.themeMode).toBe('light');
    expect(prefs.hasCompletedOnboarding).toBe(false);
    expect(getNicknameInitials('Rizqi Widih')).toBe('RW');
    expect(getNicknameInitials('Andi')).toBe('AN');
    expect(getNicknameInitials('', 'Kirafin')).toBe('KI');
  });
});
