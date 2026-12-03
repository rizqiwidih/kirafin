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
import { signInWithEmailPassword, signInWithGoogleOAuth } from '../../src/services/authSession';
import { usePreferencesStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

export default function MobileLoginScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const hasCompletedOnboarding = usePreferencesStore((s) => s.hasCompletedOnboarding);
  const nextRoute = hasCompletedOnboarding ? '/(tabs)' : '/onboarding/security';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleEmailSignIn() {
    if (!email.trim() || !password) {
      setErrorMsg('Masukkan alamat email dan kata sandi Anda.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithEmailPassword(email, password);
      void triggerHaptic('success');
      router.replace(nextRoute);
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
      void triggerHaptic('success');
      router.replace(nextRoute);
    } catch (err) {
      void triggerHaptic('error');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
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
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Masuk ke Kirafin</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          Sinkronkan workspace Anda di HP dan Web, atau lanjutkan offline secara lokal.
        </Text>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>Email</Text>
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
          <Text style={[styles.label, { color: tokens.textSecondary }]}>Kata Sandi</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Minimal 8 karakter"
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

        {errorMsg ? (
          <Text style={[styles.errorText, { color: tokens.expense }]}>{errorMsg}</Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => void handleEmailSignIn()}
          style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
        >
          <Text style={[styles.btnText, { color: tokens.onAccent }]}>
            {loading ? 'Memproses...' : 'Masuk'}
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
          <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
            Lanjutkan dengan Google
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(auth)/register')}
          style={styles.linkBtn}
        >
          <Text style={[styles.linkText, { color: tokens.accentText }]}>Buat akun baru</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace(nextRoute)}
          style={styles.linkBtn}
        >
          <Text style={[styles.linkText, { color: tokens.textSecondary }]}>
            Lanjutkan Mode Offline
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingTop: spacing.xl, paddingBottom: 40 },
  title: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 24, fontWeight: '700' },
  subtitle: { fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14, lineHeight: 20 },
  fieldGroup: { gap: 6 },
  label: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13, fontWeight: '600' },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 15,
  },
  errorText: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13, fontWeight: '600' },
  primaryBtn: { minHeight: 50, justifyContent: 'center', alignItems: 'center' },
  secondaryBtn: { minHeight: 50, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  btnText: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14, fontWeight: '700' },
  linkBtn: { minHeight: TOUCH_TARGET_MIN_PX, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14, fontWeight: '600' },
});
