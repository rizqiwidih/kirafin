import '../src/polyfills/crypto';
import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif';
import {
  Sora_300Light,
  Sora_400Regular,
  Sora_500Medium,
  Sora_600SemiBold,
  Sora_700Bold,
  useFonts,
} from '@expo-google-fonts/sora';
import { darkTheme } from '@kirafin/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter, useSegments } from 'expo-router';
import { ShareIntentProvider, useShareIntentContext } from 'expo-share-intent';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UpdateAvailableSheet } from '../src/components/UpdateAvailableSheet';
import { mobileRepository } from '../src/db/repository';
import { useAppTheme } from '../src/hooks/useAppTheme';
import { useBootstrapLocalWorkspace } from '../src/hooks/useLedgerData';
import { assertMobileEnvIfConfigured } from '../src/lib/env';
import { completeAuthFromUrl } from '../src/services/authSession';
import {
  drainAndProcessAndroidNotifications,
  syncNotificationSettingsToNative,
} from '../src/services/notificationCapture';
import { resolveInitialRoute } from '../src/services/onboardingGate';
import { getBiometricPreference, hasStoredPin } from '../src/services/pinSecurity';
import { getMobileSupabase } from '../src/services/supabase';
import {
  subscribeToWorkspaceRealtime,
  syncActiveWorkspaceMobile,
  syncAllWorkspacesOnAuthChange,
} from '../src/services/syncEngine';
import {
  checkForAppUpdate,
  cleanupDownloadedApks,
  type UpdateReleaseInfo,
} from '../src/services/updateService';
import {
  hydrateLockoutState,
  useCaptureStore,
  useLockStore,
  usePreferencesStore,
  usePrivacyStore,
  useSessionStore,
} from '../src/stores';
import { registerKirafinWidgetHandler } from '../src/widget/widgetTaskHandler';

assertMobileEnvIfConfigured();
void SplashScreen.preventAutoHideAsync();
registerKirafinWidgetHandler();

const queryClient = new QueryClient();

function AppShell({ fontsLoaded }: { readonly fontsLoaded: boolean }) {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const segments = useSegments();

  useBootstrapLocalWorkspace();

  const [pinChecked, setPinChecked] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateReleaseInfo | null>(null);

  const isHydrated = usePreferencesStore((s) => s.isHydrated);
  const hasCompletedOnboarding = usePreferencesStore((s) => s.hasCompletedOnboarding);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const userId = useSessionStore((s) => s.user.id);
  const captureEnabled = useCaptureStore((s) => s.notificationListenerEnabled);
  const captureMode = useCaptureStore((s) => s.notificationCaptureMode);
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  const isLocked = useLockStore((s) => s.isLocked);
  const setPinConfigured = useLockStore((s) => s.setPinConfigured);
  const setBiometricsEnabled = useLockStore((s) => s.setBiometricsEnabled);
  const lock = useLockStore((s) => s.lock);
  const markBackgrounded = useLockStore((s) => s.markBackgrounded);
  const evaluateResumeLock = useLockStore((s) => s.evaluateResumeLock);
  const hideBalance = usePrivacyStore((s) => s.hideBalance);

  useEffect(() => {
    let active = true;
    async function initPinAndSessionState() {
      // Restore failed-attempt/lockout state before any PIN gate evaluates.
      await hydrateLockoutState();
      const client = getMobileSupabase();
      const [pinExists, bioPref, sessionRes] = await Promise.all([
        hasStoredPin(),
        getBiometricPreference(),
        client ? client.auth.getSession().catch(() => null) : Promise.resolve(null),
      ]);
      if (!active) return;

      const supaUser = sessionRes?.data?.session?.user;
      if (supaUser) {
        useSessionStore.getState().setSessionUser({
          id: supaUser.id,
          email: supaUser.email ?? '',
          displayName:
            (supaUser.user_metadata?.display_name as string | undefined) ??
            (supaUser.user_metadata?.full_name as string | undefined) ??
            supaUser.email?.split('@')[0] ??
            'Member',
          avatarUrl: (supaUser.user_metadata?.avatar_url as string | undefined) ?? null,
        });
      }

      if (pinExists) {
        setPinConfigured(true);
        setBiometricsEnabled(bioPref);
        lock();
      } else {
        useLockStore.getState().resetLockState();
      }
      usePreferencesStore.getState().syncSystemLocaleIfNeeded();
      setPinChecked(true);
    }
    void initPinAndSessionState();
    return () => {
      active = false;
    };
  }, [lock, setBiometricsEnabled, setPinConfigured]);

  useEffect(() => {
    let active = true;
    async function handleDeepLink(url: string | null) {
      if (!url || !active) return;
      try {
        const completed = await completeAuthFromUrl(url);
        if (completed && active) {
          await syncAllWorkspacesOnAuthChange();
          void queryClient.invalidateQueries();
          router.replace(hasCompletedOnboarding ? '/(tabs)' : '/onboarding/security');
        }
      } catch {
        // Error state is handled on /auth/callback route when triggered explicitly.
      }
    }

    void Linking.getInitialURL().then((url) => handleDeepLink(url));
    const sub = Linking.addEventListener('url', (event) => {
      void handleDeepLink(event.url);
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [hasCompletedOnboarding, router]);

  useEffect(() => {
    if (isHydrated && pinChecked && fontsLoaded) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, isHydrated, pinChecked]);

  useEffect(() => {
    const decision = resolveInitialRoute({
      isHydrated,
      pinChecked,
      hasCompletedOnboarding,
      isLocked,
      currentSegment: segments[0],
    });
    if (decision && decision !== 'hold') {
      router.replace(decision);
    }
  }, [hasCompletedOnboarding, isHydrated, isLocked, pinChecked, router, segments]);

  useEffect(() => {
    void cleanupDownloadedApks();
    if (!hasCompletedOnboarding) return;
    let active = true;
    void checkForAppUpdate().then((res) => {
      if (active && res.status === 'update' && res.update) {
        setAvailableUpdate(res.update);
      }
    });
    return () => {
      active = false;
    };
  }, [hasCompletedOnboarding]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        markBackgrounded();
      } else if (nextState === 'active') {
        void cleanupDownloadedApks({ onlyIfInstalledOrStale: true });
        usePreferencesStore.getState().syncSystemLocaleIfNeeded();
        if (!usePreferencesStore.getState().hasCompletedOnboarding) {
          return;
        }
        const shouldLock = evaluateResumeLock();
        if (shouldLock) {
          hideBalance();
        }
      }
    });
    return () => subscription.remove();
  }, [evaluateResumeLock, hideBalance, markBackgrounded]);

  useEffect(() => {
    if (!userId || userId === 'offline-local-user') return;
    let active = true;
    void syncAllWorkspacesOnAuthChange().then(() => {
      if (active) {
        void queryClient.invalidateQueries();
      }
    });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!activeWorkspaceId || !userId || userId === 'offline-local-user') return;
    let active = true;
    const triggerSync = () => {
      if (!active) return;
      void syncActiveWorkspaceMobile(activeWorkspaceId).then(() => {
        if (active) {
          void queryClient.invalidateQueries();
        }
      });
    };
    triggerSync();
    const unsubscribe = subscribeToWorkspaceRealtime(activeWorkspaceId, triggerSync);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [activeWorkspaceId, userId]);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    void syncNotificationSettingsToNative({
      workspaceId: activeWorkspaceId,
      enabled: captureEnabled,
      mode: captureMode,
    });
    if (!captureEnabled) return;
    const drainQueue = () => {
      void drainAndProcessAndroidNotifications({
        workspaceId: activeWorkspaceId,
        userId,
        mode: captureMode,
      }).then((res) => {
        if (res.autoSavedCount > 0 || res.draftQueuedCount > 0) {
          void queryClient.invalidateQueries({ queryKey: ['ws', activeWorkspaceId] });
        }
      });
    };
    drainQueue();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void syncNotificationSettingsToNative({
          workspaceId: activeWorkspaceId,
          enabled: captureEnabled,
          mode: captureMode,
        });
        drainQueue();
      }
    });
    return () => sub.remove();
  }, [activeWorkspaceId, captureEnabled, captureMode, userId]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const undoTxId = response.notification.request.content.data?.undoTransactionId;
      if (typeof undoTxId === 'string' && activeWorkspaceId) {
        mobileRepository.undoAutoSavedTransaction(activeWorkspaceId, undoTxId);
        useCaptureStore.getState().setLastAutoSaved(null);
        void queryClient.invalidateQueries({ queryKey: ['ws', activeWorkspaceId] });
      }
    });
    return () => sub.remove();
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (!hasShareIntent || !hasCompletedOnboarding) return;
    const firstFile = shareIntent.files?.[0];
    const sharedUri = firstFile?.path ?? '';
    const sharedMimeType = firstFile?.mimeType ?? '';
    const sharedText = shareIntent.text ?? '';
    resetShareIntent();
    router.push({
      pathname: '/quick-add/scan',
      params: {
        sharedUri,
        sharedMimeType,
        sharedText,
      },
    });
  }, [hasCompletedOnboarding, hasShareIntent, resetShareIntent, router, shareIntent]);

  if (!isHydrated || !pinChecked) {
    return <View style={[styles.bootGate, { backgroundColor: darkTheme.bg }]} />;
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: tokens.surface },
          headerTintColor: tokens.textPrimary,
          headerTitleStyle: { fontFamily: 'Sora_600SemiBold' },
          contentStyle: { backgroundColor: tokens.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding/index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding/setup" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding/security" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/pin-lock" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/login" options={{ title: 'Masuk Akun' }} />
        <Stack.Screen name="(auth)/register" options={{ title: 'Daftar Akun' }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
        <Stack.Screen name="settings/index" options={{ title: 'Pengaturan' }} />
        <Stack.Screen name="workspace/switcher" options={{ title: 'Workspace' }} />
        <Stack.Screen name="workspace/members" options={{ title: 'Anggota & Peran' }} />
        <Stack.Screen name="workspace/invite" options={{ title: 'Undang Anggota' }} />
        <Stack.Screen name="workspace/join" options={{ title: 'Gabung Workspace' }} />
        <Stack.Screen name="notifications/rules" options={{ title: 'Notifikasi Bank' }} />
        <Stack.Screen name="notifications/queue" options={{ title: 'Antrean Draft' }} />
        <Stack.Screen name="ai/chat" options={{ title: 'Tanya Kira AI' }} />
        <Stack.Screen name="ai/settings" options={{ title: 'Pengaturan AI Kira' }} />
        <Stack.Screen name="settings/language-tone" options={{ title: 'Bahasa & Gaya Bicara' }} />
        <Stack.Screen name="settings/reminders" options={{ title: 'Pengingat & Ticker' }} />
        <Stack.Screen
          name="wallets/add"
          options={{ presentation: 'transparentModal', headerShown: false }}
        />
        <Stack.Screen
          name="wallets/edit"
          options={{ presentation: 'transparentModal', headerShown: false }}
        />
        <Stack.Screen
          name="wallets/scan-emoney"
          options={{ presentation: 'transparentModal', headerShown: false }}
        />
        <Stack.Screen name="reports/index" options={{ title: 'Laporan & Skor' }} />
        <Stack.Screen name="planning/index" options={{ title: 'Target & Tagihan' }} />
        <Stack.Screen name="planning/investments" options={{ title: 'Investasi & Valas' }} />
        <Stack.Screen name="import-export/index" options={{ title: 'Impor & Ekspor' }} />
        <Stack.Screen
          name="quick-add/keypad"
          options={{
            presentation: 'transparentModal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="quick-add/voice"
          options={{
            presentation: 'transparentModal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="quick-add/scan"
          options={{
            presentation: 'transparentModal',
            headerShown: false,
          }}
        />
      </Stack>

      <UpdateAvailableSheet release={availableUpdate} onDismiss={() => setAvailableUpdate(null)} />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Sora_300Light,
    Sora_400Regular,
    Sora_500Medium,
    Sora_600SemiBold,
    Sora_700Bold,
    InstrumentSerif_400Regular_Italic,
  });

  return (
    <GestureHandlerRootView style={styles.flex}>
      <ShareIntentProvider>
        <SafeAreaProvider>
          <QueryClientProvider client={queryClient}>
            <AppShell fontsLoaded={fontsLoaded} />
          </QueryClientProvider>
        </SafeAreaProvider>
      </ShareIntentProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bootGate: { flex: 1 },
});
