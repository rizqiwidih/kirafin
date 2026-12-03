import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { signInWithEmailPassword, signInWithGoogleOAuth } from '../../src/services/authSession';

export default function MobileLoginScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleEmailSignIn() {
    if (!email.trim() || !password) {
      setErrorMsg('Enter your email address and password.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithEmailPassword(email, password);
      router.replace('/(tabs)');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithGoogleOAuth();
      router.replace('/(tabs)');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.lg }]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>Sign in to Kirafin</Text>
      <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
        Sync your workspaces across mobile and web, or continue offline locally.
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
        <Text style={[styles.label, { color: tokens.textSecondary }]}>Password</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Minimum 8 characters"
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
        style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.sm }]}
      >
        <Text style={[styles.btnText, { color: tokens.onAccent }]}>
          {loading ? 'Signing in...' : 'Sign In'}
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
            borderRadius: radii.sm,
          },
        ]}
      >
        <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Continue with Google</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/(auth)/register')}
        style={styles.linkBtn}
      >
        <Text style={[styles.linkText, { color: tokens.accentText }]}>Create a new account</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/(tabs)')}
        style={styles.linkBtn}
      >
        <Text style={[styles.linkText, { color: tokens.textSecondary }]}>
          Continue Offline Without Cloud Account
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingTop: spacing.xl },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 14, lineHeight: 20 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 13, fontWeight: '500' },
  input: { minHeight: TOUCH_TARGET_MIN_PX, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  errorText: { fontSize: 13, fontWeight: '600' },
  primaryBtn: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  secondaryBtn: { minHeight: 48, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  btnText: { fontSize: 14, fontWeight: '600' },
  linkBtn: { minHeight: TOUCH_TARGET_MIN_PX, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontSize: 14, fontWeight: '600' },
});
