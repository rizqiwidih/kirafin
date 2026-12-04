import { getUiCopy } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { completeAuthFromUrl } from '../../src/services/authSession';
import { syncAllWorkspacesOnAuthChange } from '../../src/services/syncEngine';
import { usePreferencesStore } from '../../src/stores';

export default function AuthCallbackScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const incomingUrl = Linking.useURL();
  const params = useLocalSearchParams<{
    code?: string;
    token_hash?: string;
    type?: string;
    error?: string;
    error_description?: string;
  }>();
  const hasCompletedOnboarding = usePreferencesStore((s) => s.hasCompletedOnboarding);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const copy = getUiCopy(locale);

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function processCallback() {
      const searchPairs = new URLSearchParams();
      if (typeof params.code === 'string') searchPairs.set('code', params.code);
      if (typeof params.token_hash === 'string') searchPairs.set('token_hash', params.token_hash);
      if (typeof params.type === 'string') searchPairs.set('type', params.type);
      if (typeof params.error === 'string') searchPairs.set('error', params.error);
      if (typeof params.error_description === 'string') {
        searchPairs.set('error_description', params.error_description);
      }

      const scheme = process.env.EXPO_PUBLIC_APP_SCHEME ?? 'kirafin';
      const fallbackUrl = searchPairs.toString()
        ? `${scheme}://auth/callback?${searchPairs.toString()}`
        : '';
      const targetUrl = incomingUrl || fallbackUrl;

      if (!targetUrl) {
        if (active) {
          setStatus('error');
          setErrorMessage(copy.auth.callbackFailed);
        }
        return;
      }

      try {
        const completed = await completeAuthFromUrl(targetUrl);
        if (!completed) {
          throw new Error(copy.auth.callbackFailed);
        }
        await syncAllWorkspacesOnAuthChange();
        await queryClient.invalidateQueries();
        if (!active) return;
        setStatus('success');
        const nextRoute = hasCompletedOnboarding ? '/(tabs)' : '/onboarding/security';
        setTimeout(() => {
          if (active) {
            router.replace(nextRoute);
          }
        }, 400);
      } catch (err) {
        if (!active) return;
        setStatus('error');
        setErrorMessage(err instanceof Error ? err.message : copy.auth.callbackFailed);
      }
    }

    void processCallback();
    return () => {
      active = false;
    };
  }, [
    copy.auth.callbackFailed,
    hasCompletedOnboarding,
    incomingUrl,
    params.code,
    params.error,
    params.error_description,
    params.token_hash,
    params.type,
    queryClient,
    router,
  ]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tokens.bg }]}>
      <View style={styles.card}>
        {status === 'loading' ? (
          <>
            <ActivityIndicator size="large" color={tokens.accent} />
            <Text style={[styles.title, { color: tokens.textPrimary }]}>
              {copy.auth.callbackLoading}
            </Text>
          </>
        ) : null}

        {status === 'success' ? (
          <Text style={[styles.title, { color: tokens.income }]}>{copy.auth.callbackSuccess}</Text>
        ) : null}

        {status === 'error' ? (
          <>
            <Text style={[styles.title, { color: tokens.expense }]}>
              {errorMessage ?? copy.auth.callbackFailed}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/(auth)/login')}
              style={[styles.button, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
            >
              <Text style={[styles.buttonText, { color: tokens.onAccent }]}>
                {copy.auth.backToSignInBtn}
              </Text>
            </Pressable>
          </>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  card: {
    alignItems: 'center',
    gap: spacing.md,
    maxWidth: 320,
  },
  title: {
    fontFamily: 'Sora_600SemiBold',
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
  },
  button: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonText: {
    fontFamily: 'Sora_700Bold',
    fontSize: 14,
  },
});
