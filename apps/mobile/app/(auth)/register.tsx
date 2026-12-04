import { getUiCopy } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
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
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  resendSignupConfirmation,
  signUpWithEmailPassword,
  verifyEmailSignupOtp,
} from '../../src/services/authSession';
import { syncAllWorkspacesOnAuthChange } from '../../src/services/syncEngine';
import { usePreferencesStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

export default function MobileRegisterScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const hasCompletedOnboarding = usePreferencesStore((s) => s.hasCompletedOnboarding);
  const copy = getUiCopy(locale);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const nextRoute = hasCompletedOnboarding ? '/(tabs)' : '/onboarding/security';

  async function handleRegister() {
    if (!displayName.trim() || !email.trim() || password.length < 8) {
      setErrorMsg(copy.auth.invalidSignupFields);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      const result = await signUpWithEmailPassword(email, password, displayName);
      void triggerHaptic('success');
      if (!result.needsEmailConfirmation) {
        await syncAllWorkspacesOnAuthChange();
        router.replace(nextRoute);
        return;
      }
      setPendingConfirmation(true);
      setMessage(copy.auth.verifyEmailDesc);
    } catch (err) {
      void triggerHaptic('error');
      setErrorMsg(err instanceof Error ? err.message : 'Pendaftaran gagal.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp() {
    if (otpToken.trim().length < 6) {
      setErrorMsg(
        locale === 'id' ? 'Masukkan kode OTP 6-digit dari email.' : 'Enter the 6-digit OTP code.',
      );
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      await verifyEmailSignupOtp(email, otpToken);
      await syncAllWorkspacesOnAuthChange();
      void triggerHaptic('success');
      router.replace(nextRoute);
    } catch (err) {
      void triggerHaptic('error');
      setErrorMsg(err instanceof Error ? err.message : copy.auth.callbackFailed);
    } finally {
      setLoading(false);
    }
  }

  async function handleResendConfirmation() {
    setLoading(true);
    setErrorMsg(null);
    try {
      await resendSignupConfirmation(email);
      void triggerHaptic('success');
      setMessage(copy.auth.resendSuccess);
    } catch (err) {
      void triggerHaptic('error');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim ulang email.');
    } finally {
      setLoading(false);
    }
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
        <Text style={[styles.title, { color: tokens.textPrimary }]}>
          {pendingConfirmation ? copy.auth.verifyEmailTitle : copy.auth.registerTitle}
        </Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          {pendingConfirmation ? copy.auth.verifyEmailDesc : copy.auth.registerSubtitle}
        </Text>

        {!pendingConfirmation ? (
          <>
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: tokens.textSecondary }]}>
                {copy.auth.displayNameLabel}
              </Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder={locale === 'id' ? 'Nama Anda' : 'Your Name'}
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderControl,
                    color: tokens.textPrimary,
                    borderRadius: radii.sm,
                  },
                ]}
              />
            </View>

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
                    borderRadius: radii.sm,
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
                    borderRadius: radii.sm,
                  },
                ]}
              />
            </View>
          </>
        ) : (
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: tokens.textSecondary }]}>
              {copy.auth.otpLabel} ({email.trim()})
            </Text>
            <TextInput
              value={otpToken}
              onChangeText={setOtpToken}
              keyboardType="number-pad"
              maxLength={8}
              placeholder="123456"
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                  borderRadius: radii.sm,
                  fontVariant: ['tabular-nums'],
                },
              ]}
            />
          </View>
        )}

        {errorMsg ? (
          <View
            style={[
              styles.feedbackBox,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.expense,
                borderRadius: radii.sm,
              },
            ]}
          >
            <Text style={[styles.errorText, { color: tokens.expense }]}>{errorMsg}</Text>
          </View>
        ) : null}
        {message ? (
          <View
            style={[
              styles.feedbackBox,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.income,
                borderRadius: radii.sm,
              },
            ]}
          >
            <Text style={[styles.successText, { color: tokens.income }]}>{message}</Text>
          </View>
        ) : null}

        {!pendingConfirmation ? (
          <Pressable
            accessibilityRole="button"
            disabled={loading}
            onPress={() => void handleRegister()}
            style={[
              styles.primaryBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.full },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>
              {loading ? copy.auth.registeringBtn : copy.auth.registerBtn}
            </Text>
          </Pressable>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              disabled={loading}
              onPress={() => void handleVerifyOtp()}
              style={[
                styles.primaryBtn,
                { backgroundColor: tokens.accent, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.btnText, { color: tokens.onAccent }]}>
                {loading ? copy.auth.verifyingOtpBtn : copy.auth.verifyOtpBtn}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={loading}
              onPress={() => void handleResendConfirmation()}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  borderRadius: radii.full,
                },
              ]}
            >
              <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                {copy.auth.resendEmailBtn}
              </Text>
            </Pressable>
          </>
        )}

        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.linkBtn}>
          <Text style={[styles.linkText, { color: tokens.accentText }]}>
            {copy.auth.backToSignInBtn}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingTop: spacing.xl, paddingBottom: 40 },
  title: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 24 },
  subtitle: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14, lineHeight: 20 },
  fieldGroup: { gap: 6 },
  label: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 15,
  },
  feedbackBox: { borderWidth: 1, padding: 12 },
  errorText: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13, lineHeight: 19 },
  successText: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13, lineHeight: 19 },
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
  btnText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14 },
  linkBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  linkText: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14 },
});
