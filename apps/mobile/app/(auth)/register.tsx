import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { signUpWithEmailPassword } from '../../src/services/authSession';

export default function MobileRegisterScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleRegister() {
    if (!displayName.trim() || !email.trim() || password.length < 8) {
      setErrorMsg('Provide your display name, email, and an 8+ character password.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      await signUpWithEmailPassword(email, password, displayName);
      setMessage('Account created. Check your inbox or sign in now.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.lg }]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>Create Kirafin Account</Text>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: tokens.textSecondary }]}>Display Name</Text>
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Your Name"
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
      {message ? (
        <Text style={[styles.successText, { color: tokens.income }]}>{message}</Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        disabled={loading}
        onPress={() => void handleRegister()}
        style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
      >
        <Text style={[styles.btnText, { color: tokens.onAccent }]}>
          {loading ? 'Creating Account...' : 'Create Account'}
        </Text>
      </Pressable>

      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.linkBtn}>
        <Text style={[styles.linkText, { color: tokens.accentText }]}>Back to Sign In</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingTop: spacing.xl },
  title: { fontSize: 24, fontWeight: '700' },
  fieldGroup: { gap: 6 },
  label: { fontSize: 13, fontWeight: '500' },
  input: { minHeight: TOUCH_TARGET_MIN_PX, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  errorText: { fontSize: 13, fontWeight: '600' },
  successText: { fontSize: 13, fontWeight: '600' },
  primaryBtn: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  btnText: { fontSize: 14, fontWeight: '600' },
  linkBtn: { minHeight: TOUCH_TARGET_MIN_PX, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontSize: 14, fontWeight: '600' },
});
