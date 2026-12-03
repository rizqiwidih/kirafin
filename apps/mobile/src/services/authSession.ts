import type { QueryClient } from '@tanstack/react-query';
import { makeRedirectUri } from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { mobileRepository } from '../db/repository';
import {
  useCaptureStore,
  useLockStore,
  usePrivacyStore,
  useSessionStore,
  useSyncStore,
} from '../stores';
import { clearStoredPin } from './pinSecurity';
import { getMobileSupabase } from './supabase';

export const WIDGET_SNAPSHOT_KEY = 'kirafin_widget_snapshot_v1';

export async function signInWithEmailPassword(email: string, password: string) {
  const client = getMobileSupabase();
  if (!client) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and anon key.');
  }
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  if (data.user) {
    useSessionStore.getState().setSessionUser({
      id: data.user.id,
      email: data.user.email ?? email.trim(),
      displayName:
        (data.user.user_metadata?.display_name as string | undefined) ??
        data.user.email?.split('@')[0] ??
        'Member',
      avatarUrl: (data.user.user_metadata?.avatar_url as string | undefined) ?? null,
    });
  }
  return data;
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  displayName: string,
) {
  const client = getMobileSupabase();
  if (!client) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and anon key.');
  }
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { display_name: displayName.trim() },
    },
  });
  if (error) throw error;
  return data;
}

export async function signInWithGoogleOAuth() {
  const client = getMobileSupabase();
  if (!client) {
    throw new Error('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and anon key.');
  }

  const redirectTo = makeRedirectUri({
    scheme: process.env.EXPO_PUBLIC_APP_SCHEME ?? 'kirafin',
    path: 'auth/callback',
  });

  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });
  if (error) throw error;
  if (!data.url) {
    throw new Error('OAuth URL was not returned by Supabase.');
  }

  const authResult = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (authResult.type !== 'success' || !authResult.url) {
    throw new Error('Google sign-in was cancelled.');
  }

  const parsedUrl = new URL(authResult.url);
  const code = parsedUrl.searchParams.get('code');
  if (!code) {
    throw new Error('Missing OAuth authorization code.');
  }

  const { data: sessionData, error: exchangeError } =
    await client.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  if (sessionData.user) {
    useSessionStore.getState().setSessionUser({
      id: sessionData.user.id,
      email: sessionData.user.email ?? '',
      displayName:
        (sessionData.user.user_metadata?.full_name as string | undefined) ??
        sessionData.user.email?.split('@')[0] ??
        'Member',
      avatarUrl: (sessionData.user.user_metadata?.avatar_url as string | undefined) ?? null,
    });
  }
  return sessionData;
}

// Clears Supabase session, SQLite workspace data, PIN hash, widget cache, and memory stores (SECURITY.md).
export async function signOutAndWipeLocalData(queryClient?: QueryClient): Promise<void> {
  const client = getMobileSupabase();
  if (client) {
    await client.auth.signOut().catch(() => {});
  }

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
