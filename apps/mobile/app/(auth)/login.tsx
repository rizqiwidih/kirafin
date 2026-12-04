import { getUiCopy, type PaydayWeekendShift, type WorkspaceType } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CheckCircle2, LogOut, RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signOutAndWipeLocalData,
} from '../../src/services/authSession';
import { syncAllWorkspacesOnAuthChange } from '../../src/services/syncEngine';
import { usePreferencesStore, useSessionStore, useSyncStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

export default function MobileLoginScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useSessionStore((s) => s.user);
  const workspaces = useSessionStore((s) => s.workspaces);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const setWorkspaces = useSessionStore((s) => s.setWorkspaces);
  const syncStatus = useSyncStore((s) => s.status);
  const lastSyncedAt = useSyncStore((s) =>
    activeWorkspaceId ? (s.lastSyncedAtByWorkspace[activeWorkspaceId] ?? null) : null,
  );
  const pendingOutboxCount = useSyncStore((s) => s.pendingOutboxCount);
  const syncError = useSyncStore((s) => s.lastError);
  const hasCompletedOnboarding = usePreferencesStore((s) => s.hasCompletedOnboarding);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const copy = getUiCopy(locale);
  const nextRoute = hasCompletedOnboarding ? '/(tabs)' : '/onboarding/security';
  const isSignedIn = user.id !== 'offline-local-user' && Boolean(user.email);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function finalizeCloudSignIn() {
    const syncRes = await syncAllWorkspacesOnAuthChange();
    await queryClient.invalidateQueries();
    void triggerHaptic('success');
    if (!hasCompletedOnboarding && syncRes.restoredCloudCount > 0) {
      router.replace('/onboarding/security');
      return;
    }
    if (!hasCompletedOnboarding && router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(nextRoute);
  }

  async function handleEmailSignIn() {
    if (!email.trim() || !password) {
      setErrorMsg(
        locale === 'id'
          ? 'Masukkan alamat email dan kata sandi Anda.'
          : 'Enter your email address and password.',
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithEmailPassword(email, password);
      await finalizeCloudSignIn();
    } catch (err) {
      void triggerHaptic('error');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk akun.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithGoogleOAuth();
      await finalizeCloudSignIn();
    } catch (err) {
      void triggerHaptic('error');
      setErrorMsg(err instanceof Error ? err.message : copy.auth.googleNotEnabled);
    } finally {
      setLoading(false);
    }
  }

  async function handleManualSyncNow() {
    setLoading(true);
    setErrorMsg(null);
    try {
      await syncAllWorkspacesOnAuthChange();
      await queryClient.invalidateQueries();
      void triggerHaptic('success');
    } catch (err) {
      void triggerHaptic('error');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyinkronkan data cloud.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signOutAndWipeLocalData(queryClient);
      mobileRepository.createWorkspaceWithDefaults({
        name: locale === 'id' ? 'Pribadi' : 'Personal',
        type: 'personal',
        locale,
        userId: 'offline-local-user',
      });
      const freshList = mobileRepository.listWorkspaces().map((ws) => ({
        id: ws.id,
        name: ws.name,
        type: ws.type as WorkspaceType,
        role: 'owner' as const,
        baseCurrency: ws.baseCurrency,
        paydayDay: ws.paydayDay,
        paydayWeekendShift: ws.paydayWeekendShift as PaydayWeekendShift,
      }));
      setWorkspaces(freshList, freshList[0]?.id);
      void triggerHaptic('warning');
    } finally {
      setLoading(false);
    }
  }

  if (isSignedIn) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: tokens.bg }]}
        contentContainerStyle={[styles.content, { padding: spacing.lg }]}
      >
        <View
          style={[
            styles.signedInCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.card,
              padding: spacing.lg,
            },
          ]}
        >
          <CheckCircle2 size={28} color={tokens.income} strokeWidth={2} />
          <Text style={[styles.title, { color: tokens.textPrimary }]}>
            {copy.auth.signedInTitle}
          </Text>
          <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
            {user.displayName} · {user.email}
          </Text>
          <Text style={[styles.subtitle, { color: tokens.textMuted }]}>
            {copy.auth.signedInSubtitle}
          </Text>
          <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
            {locale === 'id'
              ? `Workspace aktif: ${workspaces.length} | Antrean cloud: ${pendingOutboxCount} | Status: ${syncStatus === 'syncing' ? 'Menyinkronkan...' : syncStatus === 'error' ? (syncError ?? 'Perlu coba ulang') : lastSyncedAt ? 'Tersinkron' : 'Siap'}`
              : `Workspaces: ${workspaces.length} | Pending upload: ${pendingOutboxCount} | Status: ${syncStatus === 'syncing' ? 'Syncing...' : syncStatus === 'error' ? (syncError ?? 'Sync error, tap Sync Now') : lastSyncedAt ? 'Synced' : 'Ready'}`}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => void handleManualSyncNow()}
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderControl,
              borderRadius: radii.full,
            },
          ]}
        >
          <View style={styles.rowCenter}>
            <RefreshCw size={16} color={tokens.textPrimary} strokeWidth={2} />
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
              {loading || syncStatus === 'syncing'
                ? locale === 'id'
                  ? 'Menyinkronkan...'
                  : 'Syncing...'
                : locale === 'id'
                  ? 'Sinkronkan Sekarang'
                  : 'Sync Now'}
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace(nextRoute))}
          style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
        >
          <Text style={[styles.btnText, { color: tokens.onAccent }]}>{copy.auth.backToAppBtn}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => void handleSignOut()}
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.expense,
              borderRadius: radii.full,
            },
          ]}
        >
          <View style={styles.rowCenter}>
            <LogOut size={16} color={tokens.expense} strokeWidth={2} />
            <Text style={[styles.btnText, { color: tokens.expense }]}>{copy.auth.signOutBtn}</Text>
          </View>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={[styles.container, { backgroundColor: tokens.bg }]}
        contentContainerStyle={[styles.content, { padding: spacing.lg }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{copy.auth.loginTitle}</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          {copy.auth.loginSubtitle}
        </Text>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>
            {copy.auth.emailLabel}
          </Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="email@example.com"
            placeholderTextColor={tokens.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderControl,
                color: tokens.textPrimary,
                borderRadius: radii.control,
              },
            ]}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>
            {copy.auth.passwordLabel}
          </Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder={locale === 'id' ? 'Minimal 8 karakter' : 'Minimum 8 characters'}
            placeholderTextColor={tokens.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderControl,
                color: tokens.textPrimary,
                borderRadius: radii.control,
              },
            ]}
          />
        </View>

        {errorMsg ? (
          <View
            style={[
              styles.errorBox,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.expense,
                borderRadius: radii.control,
              },
            ]}
          >
            <Text style={[styles.errorText, { color: tokens.expense }]}>{errorMsg}</Text>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => void handleEmailSignIn()}
          style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
        >
          <Text style={[styles.btnText, { color: tokens.onAccent }]}>
            {loading ? copy.auth.signingInBtn : copy.auth.signInBtn}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => void handleGoogleSignIn()}
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderControl,
              borderRadius: radii.full,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: tokens.textPrimary }]}>{copy.auth.googleBtn}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(auth)/register')}
          style={styles.linkBtn}
        >
          <Text style={[styles.linkText, { color: tokens.accentText }]}>
            {copy.auth.createAccountBtn}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace(nextRoute))}
          style={styles.linkBtn}
        >
          <Text style={[styles.linkText, { color: tokens.textSecondary }]}>
            {copy.auth.continueOfflineBtn}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingTop: spacing.xl, paddingBottom: 40 },
  signedInCard: { borderWidth: 1, gap: 8 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: 'Sora_700Bold', fontSize: 28, lineHeight: 32, letterSpacing: -0.4 },
  subtitle: { fontFamily: 'Sora_400Regular', fontSize: 14, lineHeight: 20 },
  fieldGroup: { gap: 6 },
  label: { fontFamily: 'Sora_600SemiBold', fontSize: 13 },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'Sora_500Medium',
    fontSize: 15,
  },
  errorBox: { borderWidth: 1, padding: 12 },
  errorText: { fontFamily: 'Sora_600SemiBold', fontSize: 13, lineHeight: 19 },
  primaryBtn: {
    minHeight: 50,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  secondaryBtn: {
    minHeight: 50,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  btnText: { fontFamily: 'Sora_700Bold', fontSize: 14 },
  linkBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  linkText: { fontFamily: 'Sora_600SemiBold', fontSize: 14 },
});
