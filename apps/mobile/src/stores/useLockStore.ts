import { create } from 'zustand';
import { computeProgressiveLockoutMs } from '../services/pinCrypto';
import { safeMobileAsyncStorage } from './storage';

const LOCKOUT_STORAGE_KEY = '@kirafin/lockout_state_v1';

interface PersistedLockoutState {
  failedAttempts: number;
  lockoutUntilMs: number | null;
  requiresFullReauth: boolean;
}

interface LockState {
  isLocked: boolean;
  hasConfiguredPin: boolean;
  biometricsEnabled: boolean;
  lockTimeoutSeconds: number;
  failedAttempts: number;
  lockoutUntilMs: number | null;
  requiresFullReauth: boolean;
  lastBackgroundedAtMs: number | null;
  setPinConfigured: (configured: boolean) => void;
  setBiometricsEnabled: (enabled: boolean) => void;
  setLockTimeoutSeconds: (seconds: number) => void;
  markBackgrounded: (nowMs?: number) => void;
  evaluateResumeLock: (nowMs?: number) => boolean;
  recordFailedAttempt: (nowMs?: number) => void;
  unlock: () => void;
  lock: () => void;
  resetLockState: () => void;
}

function persistLockoutState(state: LockState): void {
  const payload: PersistedLockoutState = {
    failedAttempts: state.failedAttempts,
    lockoutUntilMs: state.lockoutUntilMs,
    requiresFullReauth: state.requiresFullReauth,
  };
  void safeMobileAsyncStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(payload));
}

export const useLockStore = create<LockState>((set, get) => ({
  isLocked: false,
  hasConfiguredPin: false,
  biometricsEnabled: false,
  lockTimeoutSeconds: 60,
  failedAttempts: 0,
  lockoutUntilMs: null,
  requiresFullReauth: false,
  lastBackgroundedAtMs: null,
  setPinConfigured: (hasConfiguredPin) =>
    set({ hasConfiguredPin, isLocked: hasConfiguredPin ? get().isLocked : false }),
  setBiometricsEnabled: (biometricsEnabled) => set({ biometricsEnabled }),
  setLockTimeoutSeconds: (lockTimeoutSeconds) => set({ lockTimeoutSeconds }),
  markBackgrounded: (nowMs = Date.now()) => set({ lastBackgroundedAtMs: nowMs }),
  evaluateResumeLock: (nowMs = Date.now()) => {
    const state = get();
    if (!state.hasConfiguredPin) {
      if (state.isLocked || state.lastBackgroundedAtMs !== null) {
        set({ isLocked: false, lastBackgroundedAtMs: null });
      }
      return false;
    }
    if (state.lastBackgroundedAtMs === null) {
      return state.isLocked;
    }
    const elapsedSeconds = (nowMs - state.lastBackgroundedAtMs) / 1000;
    if (elapsedSeconds >= state.lockTimeoutSeconds) {
      set({ isLocked: true, lastBackgroundedAtMs: null });
      return true;
    }
    set({ lastBackgroundedAtMs: null });
    return state.isLocked;
  },
  recordFailedAttempt: (nowMs = Date.now()) => {
    set((state) => {
      const nextAttempts = state.failedAttempts + 1;
      const lockout = computeProgressiveLockoutMs(nextAttempts);
      return {
        failedAttempts: nextAttempts,
        lockoutUntilMs: lockout.cooldownMs > 0 ? nowMs + lockout.cooldownMs : state.lockoutUntilMs,
        requiresFullReauth: lockout.requiresFullReauth,
      };
    });
    persistLockoutState(get());
  },
  unlock: () => {
    set({
      isLocked: false,
      failedAttempts: 0,
      lockoutUntilMs: null,
      requiresFullReauth: false,
      lastBackgroundedAtMs: null,
    });
    persistLockoutState(get());
  },
  lock: () =>
    set((state) => ({
      isLocked: state.hasConfiguredPin ? true : state.isLocked,
    })),
  resetLockState: () => {
    set({
      isLocked: false,
      hasConfiguredPin: false,
      biometricsEnabled: false,
      failedAttempts: 0,
      lockoutUntilMs: null,
      requiresFullReauth: false,
      lastBackgroundedAtMs: null,
    });
    void safeMobileAsyncStorage.removeItem(LOCKOUT_STORAGE_KEY);
  },
}));

// Restores failed-attempt/lockout state after process death before any PIN check runs.
export async function hydrateLockoutState(): Promise<void> {
  try {
    const raw = await safeMobileAsyncStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<PersistedLockoutState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' &&
      Number.isInteger(parsed.failedAttempts) &&
      parsed.failedAttempts >= 0
        ? parsed.failedAttempts
        : 0;
    const lockoutUntilMs =
      typeof parsed.lockoutUntilMs === 'number' && Number.isFinite(parsed.lockoutUntilMs)
        ? parsed.lockoutUntilMs
        : null;
    useLockStore.setState({
      failedAttempts,
      lockoutUntilMs,
      requiresFullReauth: parsed.requiresFullReauth === true,
    });
  } catch {
    // Corrupt or unavailable storage must not block app startup.
  }
}
