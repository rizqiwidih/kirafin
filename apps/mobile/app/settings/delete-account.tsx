import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ScreenHeader } from '../../src/components/v2/Headers';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { deleteAccount } from '../../src/services/deleteAccount';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

export default function DeleteAccountScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const workspaces = useSessionStore((s) => s.workspaces);
  const isId = locale === 'id';

  const workspaceName =
    workspaces.find((workspace) => workspace.id === activeWorkspaceId)?.name ?? 'DELETE';

  const [confirmation, setConfirmation] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'success'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canConfirm = confirmation.trim() === workspaceName && status !== 'loading';

  async function handleDelete() {
    setStatus('loading');
    setErrorMessage(null);
    try {
      await deleteAccount();
      setStatus('success');
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : isId
            ? 'Penghapusan akun gagal.'
            : 'Account deletion failed.',
      );
    }
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <ScreenHeader title={isId ? 'Hapus akun' : 'Delete account'} />

      <View
        style={[
          styles.card,
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderRadius: radii.card,
            padding: spacing.md,
          },
        ]}
      >
        <Text style={[styles.body, { color: tokens.textSecondary }]}>
          {isId
            ? 'Akun, sesi cloud, dan seluruh data lokal di perangkat ini dihapus segera. Workspace bersama tetap ada dan kepemilikannya dialihkan ke anggota paling awal.'
            : 'Your account, cloud session, and all local data on this device are removed immediately. Shared workspaces stay and ownership transfers to the earliest member.'}
        </Text>
        <Text style={[styles.body, { color: tokens.textSecondary }]}>
          {isId
            ? `Ketik nama workspace "${workspaceName}" untuk konfirmasi.`
            : `Type the workspace name "${workspaceName}" to confirm.`}
        </Text>
        <TextInput
          value={confirmation}
          onChangeText={setConfirmation}
          autoCapitalize="none"
          placeholder={workspaceName}
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.input,
            {
              color: tokens.textPrimary,
              borderColor: tokens.borderControl,
              backgroundColor: tokens.bg,
              borderRadius: radii.control,
            },
          ]}
        />
      </View>

      {status === 'error' ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.expense,
              borderRadius: radii.card,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.body, { color: tokens.expense }]}>{errorMessage}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleDelete()}
            style={[
              styles.secondaryBtn,
              { borderColor: tokens.borderControl, borderRadius: radii.pill },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
              {isId ? 'Coba lagi' : 'Retry'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {status === 'success' ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.income,
              borderRadius: radii.card,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.body, { color: tokens.income }]}>
            {isId
              ? 'Akun dihapus. Data lokal sudah dibersihkan.'
              : 'Account deleted. Local data is cleared.'}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/(auth)/login')}
            style={[
              styles.primaryBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.pill },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>
              {isId ? 'Kembali ke masuk' : 'Back to sign in'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {status === 'loading' ? (
        <ActivityIndicator color={tokens.accent} />
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={!canConfirm}
          onPress={() => void handleDelete()}
          style={[
            styles.primaryBtn,
            {
              backgroundColor: canConfirm ? tokens.expense : tokens.surfaceElevated,
              borderRadius: radii.pill,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: canConfirm ? tokens.surface : tokens.textMuted }]}>
            {isId ? 'Hapus akun sekarang' : 'Delete account now'}
          </Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  card: { borderWidth: 1, gap: spacing.sm },
  body: { fontSize: 13, lineHeight: 19 },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    fontSize: 14,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  btnText: { fontSize: 13, fontWeight: '600' },
});
