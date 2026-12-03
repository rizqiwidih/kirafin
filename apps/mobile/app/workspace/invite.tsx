import { generateInviteCode } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { QrMatrixView } from '../../src/components/QrMatrixView';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useWalletsQuery } from '../../src/hooks/useLedgerData';
import { getMobileSupabase } from '../../src/services/supabase';
import { useSessionStore } from '../../src/stores';

type InviteRole = 'co_admin' | 'child' | 'viewer';

export default function InviteMemberScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const currentUser = useSessionStore((s) => s.user);
  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const wallets = walletsQuery.data ?? [];

  const [role, setRole] = useState<InviteRole>('co_admin');
  const [selectedWalletIds, setSelectedWalletIds] = useState<string[]>([]);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [invites, setInvites] = useState(() =>
    activeWorkspaceId ? mobileRepository.listLocalInvites(activeWorkspaceId) : [],
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  function toggleWallet(id: string) {
    setSelectedWalletIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleGenerateInvite() {
    if (!activeWorkspaceId) return;
    if (role === 'child' && selectedWalletIds.length === 0) {
      setStatusMsg('Select at least one allowance wallet for a child invite.');
      return;
    }

    const code = generateInviteCode();
    const expiresAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

    const localInvite = mobileRepository.saveLocalInvite({
      workspaceId: activeWorkspaceId,
      inviteCode: code,
      role,
      assignedWalletIds: role === 'child' ? selectedWalletIds : [],
      createdBy: currentUser.id,
      expiresAt,
      maxUses: 1,
    });

    const client = getMobileSupabase();
    if (client) {
      await client.from('workspace_invites').insert({
        id: localInvite.id,
        workspace_id: activeWorkspaceId,
        invite_code: code,
        role,
        assigned_wallet_ids: role === 'child' ? selectedWalletIds : [],
        created_by: currentUser.id,
        expires_at: expiresAt,
        max_uses: 1,
      });
    }

    setGeneratedCode(code);
    setInvites(mobileRepository.listLocalInvites(activeWorkspaceId));
    setStatusMsg('Invite ready. Share code, deep link, or QR code below.');
  }

  async function handleShare(inviteUrl: string) {
    await Share.share({
      message: `Join my Kirafin workspace using code ${generatedCode ?? ''} or link: ${inviteUrl}`,
    });
  }

  function handleRevoke(id: string) {
    if (!activeWorkspaceId) return;
    mobileRepository.revokeLocalInvite(id);
    const client = getMobileSupabase();
    if (client) {
      void client
        .from('workspace_invites')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', id);
    }
    setInvites(mobileRepository.listLocalInvites(activeWorkspaceId));
  }

  const webBaseUrl = process.env.EXPO_PUBLIC_WEB_BASE_URL ?? 'https://kirafin.vercel.app';
  const shareUrl = generatedCode ? `${webBaseUrl}/join/${generatedCode}` : null;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>Invite Workspace Member</Text>

      <Text style={[styles.label, { color: tokens.textSecondary }]}>Member Role</Text>
      <View style={styles.row}>
        {(['co_admin', 'child', 'viewer'] as const).map((r) => (
          <Pressable
            key={r}
            accessibilityRole="button"
            onPress={() => setRole(r)}
            style={[
              styles.chip,
              {
                backgroundColor: role === r ? tokens.accent : tokens.surface,
                borderColor: role === r ? tokens.accent : tokens.borderControl,
                borderRadius: radii.sm,
              },
            ]}
          >
            <Text
              style={[styles.btnText, { color: role === r ? tokens.onAccent : tokens.textPrimary }]}
            >
              {r}
            </Text>
          </Pressable>
        ))}
      </View>

      {role === 'child' ? (
        <View style={styles.section}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>
            Pre-Assign Allowance Wallets (Required)
          </Text>
          {wallets.map((w) => {
            const checked = selectedWalletIds.includes(w.id);
            return (
              <Pressable
                key={w.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() => toggleWallet(w.id)}
                style={[
                  styles.walletRow,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: checked ? tokens.accent : tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                  {checked ? '[Selected] ' : '[ ] '}
                  {w.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={() => void handleGenerateInvite()}
        style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.sm }]}
      >
        <Text style={[styles.btnText, { color: tokens.onAccent }]}>Generate Invite Code & QR</Text>
      </Pressable>

      {statusMsg ? (
        <Text style={[styles.label, { color: tokens.accentText }]}>{statusMsg}</Text>
      ) : null}

      {generatedCode && shareUrl ? (
        <View
          style={[
            styles.qrCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.md,
              padding: spacing.lg,
            },
          ]}
        >
          <QrMatrixView value={shareUrl} />
          <Text style={[styles.codeText, { color: tokens.textPrimary }]}>{generatedCode}</Text>
          <Text style={[styles.urlText, { color: tokens.textSecondary }]}>{shareUrl}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleShare(shareUrl)}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.borderControl,
                borderRadius: radii.sm,
              },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Share Invite Link</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Active Invites</Text>
      {invites.map((inv) => (
        <View
          key={inv.id}
          style={[
            styles.inviteRow,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.sm,
              padding: spacing.md,
            },
          ]}
        >
          <View>
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
              {inv.inviteCode} ({inv.role})
            </Text>
            <Text style={[styles.urlText, { color: tokens.textSecondary }]}>
              {inv.revokedAt ? 'Revoked' : `Expires ${inv.expiresAt.slice(0, 10)}`}
            </Text>
          </View>
          {!inv.revokedAt ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => handleRevoke(inv.id)}
              style={[styles.revokeBtn, { borderColor: tokens.expense, borderRadius: radii.sm }]}
            >
              <Text style={[styles.btnText, { color: tokens.expense }]}>Revoke</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '700' },
  sectionTitle: { fontSize: 16, fontWeight: '600', marginTop: 8 },
  label: { fontSize: 13, fontWeight: '500' },
  row: { flexDirection: 'row', gap: TOUCH_TARGET_GAP_MIN_PX },
  chip: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  section: { gap: 8 },
  walletRow: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  primaryBtn: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: { fontSize: 13, fontWeight: '600' },
  qrCard: { borderWidth: 1, alignItems: 'center', gap: 12 },
  codeText: { fontSize: 22, fontWeight: '700', letterSpacing: 1.5 },
  urlText: { fontSize: 12, textAlign: 'center' },
  inviteRow: {
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  revokeBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
});
