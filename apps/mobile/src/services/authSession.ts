import type { EmailOtpType, User } from '@supabase/supabase-js';
import type { QueryClient } from '@tanstack/react-query';
import { makeRedirectUri } from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { mobileRepository } from '../db/repository';
import {
  useCaptureStore,
  useLockStore,
  usePreferencesStore,
  usePrivacyStore,
  useSessionStore,
  useSyncStore,
} from '../stores';
import {
  formatFriendlyAuthError,
  isConfiguredAuthCallbackUrl,
  parseAuthCallbackParams,
} from './authCallbackParser';
import { clearStoredPin } from './pinSecurity';
import { getMobileSupabase } from './supabase';

const MAX_COMPLETED_AUTH_KEYS = 32;
const inflightAuthExchanges = new Map<string, Promise<boolean>>();
const completedAuthKeys = new Set<string>();

export function __resetAuthCallbackExchangeCacheForTests(): void {
  inflightAuthExchanges.clear();
  completedAuthKeys.clear();
}

function recordCompletedAuthKey(key: string): void {
  if (completedAuthKeys.size >= MAX_COMPLETED_AUTH_KEYS) {
    const oldest = completedAuthKeys.values().next().value;
    if (oldest) {
      completedAuthKeys.delete(oldest);
    }
  }
  completedAuthKeys.add(key);
}

function buildAuthCallbackDedupeKey(
  url: string,
  parsed: ReturnType<typeof parseAuthCallbackParams>,
): string {
  if (parsed.code) return `code:${parsed.code}`;
  if (parsed.tokenHash && parsed.type) return `otp:${parsed.type}:${parsed.tokenHash}`;
  return `url:${url}`;
}

export const WIDGET_SNAPSHOT_KEY = 'kirafin_widget_snapshot_v1';

const VALID_EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

export function getMobileAuthRedirectUri(): string {
  return makeRedirectUri({
    scheme: process.env.EXPO_PUBLIC_APP_SCHEME ?? 'kirafin',
    path: 'auth/callback',
  });
}

function syncSessionStoreUser(user: User | null | undefined, fallbackEmail = ''): void {
  if (!user) return;
  useSessionStore.getState().setSessionUser({
    id: user.id,
    email: user.email ?? fallbackEmail,
    displayName:
      (user.user_metadata?.display_name as string | undefined) ??
      (user.user_metadata?.full_name as string | undefined) ??
      user.email?.split('@')[0] ??
      'Member',
    avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? null,
  });
}

async function checkGoogleProviderEnabledOnSupabase(): Promise<boolean> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return true;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/settings`, {
      headers: { apikey: anonKey },
      signal: controller.signal,
    });
    if (!response.ok) return true;
    const payload = (await response.json()) as { external?: Record<string, boolean> };
    return payload.external?.google !== false;
  } catch {
    return true;
  } finally {
    clearTimeout(timer);
  }
}

export async function signInWithEmailPassword(email: string, password: string) {
  const locale = usePreferencesStore.getState().resolvedLocale;
  const client = getMobileSupabase();
  if (!client) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and anon key.');
  }
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    throw new Error(formatFriendlyAuthError(error.message, locale));
  }
  syncSessionStoreUser(data.user, email.trim());
  return data;
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  displayName: string,
) {
  const locale = usePreferencesStore.getState().resolvedLocale;
  const client = getMobileSupabase();
  if (!client) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and anon key.');
  }

  const emailRedirectTo = getMobileAuthRedirectUri();
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo,
      data: { display_name: displayName.trim() },
    },
  });
  if (error) {
    throw new Error(formatFriendlyAuthError(error.message, locale));
  }

  // Supabase returns empty identities array when email is already registered and confirmed.
  const alreadyRegistered =
    Boolean(data.user) && Array.isArray(data.user?.identities) && data.user.identities.length === 0;
  if (alreadyRegistered) {
    throw new Error(formatFriendlyAuthError('User already registered', locale));
  }

  if (data.session) {
    syncSessionStoreUser(data.user, email.trim());
  }
  return {
    ...data,
    needsEmailConfirmation: !data.session,
  };
}

export async function verifyEmailSignupOtp(email: string, token: string) {
  const locale = usePreferencesStore.getState().resolvedLocale;
  const client = getMobileSupabase();
  if (!client) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and anon key.');
  }
  const { data, error } = await client.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'signup',
  });
  if (error) {
    throw new Error(formatFriendlyAuthError(error.message, locale));
  }
  syncSessionStoreUser(data.user ?? data.session?.user, email.trim());
  return data;
}

export async function resendSignupConfirmation(email: string) {
  const locale = usePreferencesStore.getState().resolvedLocale;
  const client = getMobileSupabase();
  if (!client) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and anon key.');
  }
  const { error } = await client.auth.resend({
    type: 'signup',
    email: email.trim(),
    options: { emailRedirectTo: getMobileAuthRedirectUri() },
  });
  if (error) {
    throw new Error(formatFriendlyAuthError(error.message, locale));
  }
}

export async function completeAuthFromUrl(url: string): Promise<boolean> {
  const scheme = process.env.EXPO_PUBLIC_APP_SCHEME ?? 'kirafin';
  if (!isConfiguredAuthCallbackUrl(url, scheme)) {
    throw new Error('Authentication callback URL does not match the configured app redirect.');
  }

  const parsed = parseAuthCallbackParams(url);
  const locale = usePreferencesStore.getState().resolvedLocale;
  const client = getMobileSupabase();
  if (!client) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and anon key.');
  }

  if (parsed.errorDescription || parsed.errorCode) {
    const rawMsg = parsed.errorDescription ?? parsed.errorCode ?? 'Authentication failed.';
    throw new Error(formatFriendlyAuthError(rawMsg, locale));
  }

  const dedupeKey = buildAuthCallbackDedupeKey(url, parsed);

  if (completedAuthKeys.has(dedupeKey)) {
    const { data: existingSession } = await client.auth.getSession().catch(() => ({
      data: { session: null },
    }));
    if (existingSession.session?.user) {
      syncSessionStoreUser(existingSession.session.user);
      return true;
    }
  }

  const inflight = inflightAuthExchanges.get(dedupeKey);
  if (inflight) {
    return inflight;
  }

  const runExchange = (async (): Promise<boolean> => {
    const hydrateExistingSession = async (): Promise<boolean> => {
      const { data: existingSession } = await client.auth.getSession().catch(() => ({
        data: { session: null },
      }));
      if (existingSession.session?.user) {
        syncSessionStoreUser(existingSession.session.user);
        recordCompletedAuthKey(dedupeKey);
        return true;
      }
      return false;
    };

    if (parsed.code) {
      const { data, error } = await client.auth.exchangeCodeForSession(parsed.code);
      if (error) {
        // Android deep link listener, AuthCallbackScreen, and WebBrowser can race on the same code.
        if (await hydrateExistingSession()) {
          return true;
        }
        throw new Error(formatFriendlyAuthError(error.message, locale));
      }
      syncSessionStoreUser(data.user ?? data.session?.user);
      recordCompletedAuthKey(dedupeKey);
      return true;
    }

    if (parsed.tokenHash && parsed.type) {
      if (!VALID_EMAIL_OTP_TYPES.has(parsed.type as EmailOtpType)) {
        throw new Error('Unsupported authentication token type in callback.');
      }
      const { data, error } = await client.auth.verifyOtp({
        token_hash: parsed.tokenHash,
        type: parsed.type as EmailOtpType,
      });
      if (error) {
        if (await hydrateExistingSession()) {
          return true;
        }
        throw new Error(formatFriendlyAuthError(error.message, locale));
      }
      syncSessionStoreUser(data.user ?? data.session?.user);
      recordCompletedAuthKey(dedupeKey);
      return true;
    }

    throw new Error('Unsupported authentication callback payload.');
  })().finally(() => {
    inflightAuthExchanges.delete(dedupeKey);
  });

  inflightAuthExchanges.set(dedupeKey, runExchange);
  return runExchange;
}

export async function signInWithGoogleOAuth() {
  const locale = usePreferencesStore.getState().resolvedLocale;
  const client = getMobileSupabase();
  if (!client) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and anon key.');
  }

  const googleEnabled = await checkGoogleProviderEnabledOnSupabase();
  if (!googleEnabled) {
    throw new Error(
      formatFriendlyAuthError('Unsupported provider: provider is not enabled', locale),
    );
  }

  const redirectTo = getMobileAuthRedirectUri();
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });
  if (error) {
    throw new Error(formatFriendlyAuthError(error.message, locale));
  }
  if (!data.url) {
    throw new Error('OAuth URL was not returned by Supabase.');
  }

  const authResult = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (authResult.type !== 'success' || !authResult.url) {
    throw new Error(
      locale === 'id'
        ? 'Masuk Google dibatalkan atau belum selesai.'
        : 'Google sign-in was cancelled.',
    );
  }

  const completed = await completeAuthFromUrl(authResult.url);
  if (!completed) {
    throw new Error(
      locale === 'id'
        ? 'Kode otorisasi Google tidak ditemukan pada respons callback.'
        : 'Missing OAuth authorization payload in callback URL.',
    );
  }
  return completed;
}

// Clears SQLite workspace data, PIN hash, widget cache, and memory stores (SECURITY.md).
export async function wipeLocalData(queryClient?: QueryClient): Promise<void> {
  mobileRepository.clearAllLocalWorkspaceData();
  await clearStoredPin();
  await SecureStore.deleteItemAsync(WIDGET_SNAPSHOT_KEY).catch(() => {});

  usePrivacyStore.getState().hideBalance();
  useLockStore.getState().resetLockState();
  useCaptureStore.getState().resetCaptureState();
  useSessionStore.getState().clearSession();
  useSyncStore.getState().clearSyncState();
  queryClient?.clear();
}

// Clears Supabase session, then every local artefact (SECURITY.md).
export async function signOutAndWipeLocalData(queryClient?: QueryClient): Promise<void> {
  const client = getMobileSupabase();
  if (client) {
    await client.auth.signOut().catch(() => {});
  }
  await wipeLocalData(queryClient);
}
