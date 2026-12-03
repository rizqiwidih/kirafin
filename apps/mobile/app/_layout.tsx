import '../src/polyfills/crypto';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter, useSegments } from 'expo-router';
import { ShareIntentProvider, useShareIntentContext } from 'expo-share-intent';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { mobileRepository } from '../src/db/repository';
import { useAppTheme } from '../src/hooks/useAppTheme';
import { useBootstrapLocalWorkspace } from '../src/hooks/useLedgerData';
import { drainAndProcessAndroidNotifications } from '../src/services/notificationCapture';
import { getBiometricPreference, hasStoredPin } from '../src/services/pinSecurity';
import {
  subscribeToWorkspaceRealtime,
  syncActiveWorkspaceMobile,
} from '../src/services/syncEngine';
import { useCaptureStore, useLockStore, usePrivacyStore, useSessionStore } from '../src/stores';
import { registerKirafinWidgetHandler } from '../src/widget/widgetTaskHandler';

registerKirafinWidgetHandler();

const queryClient = new QueryClient();

function AppShell() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const segments = useSegments();

  useBootstrapLocalWorkspace();

  const [pinChecked, setPinChecked] = useState(false);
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
    async function initPinState() {
      const [pinExists, bioPref] = await Promise.all([hasStoredPin(), getBiometricPreference()]);
      if (!active) return;
      setPinConfigured(pinExists);
      setBiometricsEnabled(bioPref);
      if (pinExists) {
        lock();
      }
      setPinChecked(true);
    }
    void initPinState();
    return () => {
      active = false;
    };
  }, [lock, setBiometricsEnabled, setPinConfigured]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        markBackgrounded();
      } else if (nextState === 'active') {
        const shouldLock = evaluateResumeLock();
        if (shouldLock) {
          hideBalance();
        }
      }
    });
    return () => subscription.remove();
  }, [evaluateResumeLock, hideBalance, markBackgrounded]);

  useEffect(() => {
    if (!activeWorkspaceId) return;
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
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (!activeWorkspaceId || !captureEnabled) return;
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
    if (!hasShareIntent) return;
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
  }, [hasShareIntent, resetShareIntent, router, shareIntent]);

  useEffect(() => {
    if (!pinChecked) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (isLocked && !inAuthGroup) {
      router.replace('/(auth)/pin-lock');
    }
  }, [isLocked, pinChecked, router, segments]);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: tokens.surface },
        headerTintColor: tokens.textPrimary,
        contentStyle: { backgroundColor: tokens.bg },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)/pin-lock" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)/login" options={{ title: 'Sign In' }} />
      <Stack.Screen name="(auth)/register" options={{ title: 'Create Account' }} />
      <Stack.Screen name="workspace/switcher" options={{ title: 'Workspaces' }} />
      <Stack.Screen name="workspace/members" options={{ title: 'Members & Roles' }} />
      <Stack.Screen name="workspace/invite" options={{ title: 'Invite Member' }} />
      <Stack.Screen name="workspace/join" options={{ title: 'Join Workspace' }} />
      <Stack.Screen name="notifications/rules" options={{ title: 'Notification Capture' }} />
      <Stack.Screen name="notifications/queue" options={{ title: 'Notification Drafts' }} />
      <Stack.Screen name="ai/chat" options={{ title: 'Ask Kira AI' }} />
      <Stack.Screen name="ai/settings" options={{ title: 'AI Provider Settings' }} />
      <Stack.Screen name="settings/language-tone" options={{ title: 'Language & Tone' }} />
      <Stack.Screen name="settings/reminders" options={{ title: 'Reminders & Ticker' }} />
      <Stack.Screen name="wallets/add" options={{ presentation: 'modal', title: 'Add Wallet' }} />
      <Stack.Screen name="wallets/edit" options={{ presentation: 'modal', title: 'Edit Wallet' }} />
      <Stack.Screen
        name="wallets/scan-emoney"
        options={{ presentation: 'modal', title: 'Scan E-Money Card' }}
      />
      <Stack.Screen name="reports/index" options={{ title: 'Reports & Health Score' }} />
      <Stack.Screen name="planning/index" options={{ title: 'Planning & Goals' }} />
      <Stack.Screen name="planning/investments" options={{ title: 'Investments & Forex' }} />
      <Stack.Screen name="import-export/index" options={{ title: 'Import & Export' }} />
      <Stack.Screen
        name="quick-add/keypad"
        options={{
          presentation: 'modal',
          title: 'Quick Add',
        }}
      />
      <Stack.Screen
        name="quick-add/voice"
        options={{
          presentation: 'modal',
          title: 'Voice Input',
        }}
      />
      <Stack.Screen
        name="quick-add/scan"
        options={{
          presentation: 'modal',
          title: 'Scan Receipt & Proof',
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ShareIntentProvider>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AppShell />
        </QueryClientProvider>
      </SafeAreaProvider>
    </ShareIntentProvider>
  );
}
