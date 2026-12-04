import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockExchangeCodeForSession = vi.fn();
const mockVerifyOtp = vi.fn();
const mockSetSession = vi.fn();
const mockGetSession = vi.fn();

vi.mock('expo-auth-session', () => ({
  makeRedirectUri: () => 'kirafin://auth/callback',
}));

vi.mock('expo-secure-store', () => ({
  deleteItemAsync: vi.fn(async () => {}),
}));

vi.mock('expo-web-browser', () => ({
  openAuthSessionAsync: vi.fn(),
}));

vi.mock('../src/db/repository', () => ({
  mobileRepository: {
    clearAllLocalWorkspaceData: vi.fn(),
  },
}));

vi.mock('../src/services/pinSecurity', () => ({
  clearStoredPin: vi.fn(async () => {}),
}));

vi.mock('../src/services/supabase', () => ({
  getMobileSupabase: () => ({
    auth: {
      exchangeCodeForSession: mockExchangeCodeForSession,
      verifyOtp: mockVerifyOtp,
      setSession: mockSetSession,
      getSession: mockGetSession,
    },
  }),
}));

import {
  __resetAuthCallbackExchangeCacheForTests,
  completeAuthFromUrl,
} from '../src/services/authSession';
import { useSessionStore } from '../src/stores';

describe('@kirafin/mobile PKCE auth callback deduplication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetAuthCallbackExchangeCacheForTests();
    useSessionStore.getState().clearSession();
  });

  it('deduplicates concurrent and repeated calls with the same PKCE code', async () => {
    const fakeUser = {
      id: 'user-123',
      email: 'bohmumet01@gmail.com',
      user_metadata: { full_name: 'Boh Mumet 01' },
    };

    mockExchangeCodeForSession.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(() => {
            resolve({ data: { user: fakeUser, session: { user: fakeUser } }, error: null });
          }, 10);
        }),
    );
    mockGetSession.mockResolvedValue({ data: { session: { user: fakeUser } }, error: null });

    const [r1, r2] = await Promise.all([
      completeAuthFromUrl('kirafin://auth/callback?code=pkce_once'),
      completeAuthFromUrl('kirafin://auth/callback?code=pkce_once'),
    ]);
    const r3 = await completeAuthFromUrl('kirafin://auth/callback?code=pkce_once');

    expect(r1).toBe(true);
    expect(r2).toBe(true);
    expect(r3).toBe(true);
    expect(mockExchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(useSessionStore.getState().user.email).toBe('bohmumet01@gmail.com');
  });

  it('falls back cleanly if PKCE code verifier was already consumed by a concurrent handler', async () => {
    const fakeUser = {
      id: 'user-456',
      email: 'bohmumet01@gmail.com',
      user_metadata: { display_name: 'Boh Mumet' },
    };

    mockExchangeCodeForSession.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'PKCE code verifier not found in storage.' },
    });
    mockGetSession.mockResolvedValue({
      data: { session: { user: fakeUser } },
      error: null,
    });

    const ok = await completeAuthFromUrl('kirafin://auth/callback?code=already_consumed');
    expect(ok).toBe(true);
    expect(useSessionStore.getState().user.id).toBe('user-456');
  });
});
