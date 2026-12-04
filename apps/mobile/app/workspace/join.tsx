import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { getMobileSupabase } from '../../src/services/supabase';
import { syncAllWorkspacesOnAuthChange } from '../../src/services/syncEngine';
import { usePreferencesStore } from '../../src/stores';

interface InvitePreview {
  readonly workspace_name: string;
  readonly workspace_type: string;
  readonly role: string;
  readonly expires_at: string;
}

export default function JoinWorkspaceScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';
  const [codeInput, setCodeInput] = useState('');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function extractInviteCode(raw: string): string {
    const trimmed = raw.trim();
    if (trimmed.includes('/join/')) {
      return (trimmed.split('/join/').pop() ?? '').trim().toUpperCase();
    }
    return trimmed.toUpperCase();
  }

  async function handlePreviewInvite() {
    const code = extractInviteCode(codeInput);
    if (!code) {
      setErrorMsg('Enter an invite code or paste an invite link.');
      return;
    }

    const baseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    if (!baseUrl || !anonKey) {
      setErrorMsg('Supabase is not configured in this build.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetch(
        `${baseUrl}/functions/v1/invite-redeem?code=${encodeURIComponent(code)}`,
        {
          headers: { apikey: anonKey },
        },
      );
      const data = (await response.json()) as InvitePreview & { error?: { message: string } };
      if (!response.ok) {
        setPreview(null);
        setErrorMsg(data.error?.message ?? 'Invite code could not be verified.');
        return;
      }
      setPreview(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRedeemInvite() {
    const code = extractInviteCode(codeInput);
    const client = getMobileSupabase();
    if (!client) {
      setErrorMsg('Sign in to a Supabase account before joining a shared workspace.');
      return;
    }

    const { data: sessionData } = await client.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) {
      setErrorMsg('Sign in first to redeem this invite.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const baseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
      const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
      const response = await fetch(`${baseUrl}/functions/v1/invite-redeem`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          apikey: anonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ invite_code: code }),
      });
      const result = (await response.json()) as {
        workspace_id?: string;
        error?: { message: string };
      };
      if (!response.ok || !result.workspace_id) {
        setErrorMsg(
          result.error?.message ??
            (isId ? 'Gagal bergabung ke workspace.' : 'Unable to join workspace.'),
        );
        return;
      }
      await syncAllWorkspacesOnAuthChange();
      router.replace('/(tabs)');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : isId ? 'Kesalahan jaringan.' : 'Network error.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>
        {isId ? 'Gabung Workspace Bersama' : 'Join Shared Workspace'}
      </Text>
      <Text style={[styles.label, { color: tokens.textSecondary }]}>
        {isId
          ? 'Masukkan kode undangan (misal KRF-8X92P1) atau tempel tautan undangan.'
          : 'Enter the invite code (e.g. KRF-8X92P1) or paste a scanned invite link.'}
      </Text>

      <TextInput
        value={codeInput}
        onChangeText={setCodeInput}
        autoCapitalize="characters"
        placeholder="KRF-XXXXXX"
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

      <Pressable
        accessibilityRole="button"
        disabled={loading}
        onPress={() => void handlePreviewInvite()}
        style={[
          styles.secondaryBtn,
          {
            backgroundColor: tokens.surfaceElevated,
            borderColor: tokens.borderControl,
            borderRadius: radii.full,
          },
        ]}
      >
        <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
          {loading
            ? isId
              ? 'Memeriksa Kode...'
              : 'Checking Invite...'
            : isId
              ? 'Pratinjau Workspace'
              : 'Preview Workspace'}
        </Text>
      </Pressable>

      {errorMsg ? (
        <Text style={[styles.errorText, { color: tokens.expense }]}>{errorMsg}</Text>
      ) : null}

      {preview ? (
        <View
          style={[
            styles.previewCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.accentText,
              borderRadius: radii.md,
              padding: spacing.lg,
            },
          ]}
        >
          <Text style={[styles.previewTitle, { color: tokens.textPrimary }]}>
            {preview.workspace_name}
          </Text>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>
            {isId ? 'Tipe' : 'Type'}: {preview.workspace_type} · {isId ? 'Peran' : 'Assigned Role'}:{' '}
            {preview.role}
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={loading}
            onPress={() => void handleRedeemInvite()}
            style={[
              styles.primaryBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.full },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>
              {isId ? 'Gabung Workspace' : 'Join Workspace'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '700' },
  label: { fontSize: 13 },
  input: { minHeight: TOUCH_TARGET_MIN_PX, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  btnText: { fontSize: 14, fontWeight: '600' },
  errorText: { fontSize: 13, fontWeight: '600' },
  previewCard: { borderWidth: 1, gap: 8 },
  previewTitle: { fontSize: 18, fontWeight: '700' },
});
