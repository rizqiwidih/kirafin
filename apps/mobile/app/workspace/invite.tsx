import { generateInviteCode } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { QrMatrixView } from '../../src/components/QrMatrixView';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { getMobileSupabase } from '../../src/services/supabase';
import { useSessionStore } from '../../src/stores';

export default function InviteMemberScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const currentUser = useSessionStore((s) => s.user);

  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [invites, setInvites] = useState(() =>
    activeWorkspaceId ? mobileRepository.listLocalInvites(activeWorkspaceId) : [],
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function handleGenerateInvite() {
    if (!activeWorkspaceId) return;

    const code = generateInviteCode();
    const expiresAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

    const localInvite = mobileRepository.saveLocalInvite({
      workspaceId: activeWorkspaceId,
      inviteCode: code,
      role: 'member',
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
        role: 'member',
        created_by: currentUser.id,
        expires_at: expiresAt,
        max_uses: 1,
      });
    }

    setGeneratedCode(code);
    setInvites(mobileRepository.listLocalInvites(activeWorkspaceId));
    setStatusMsg('Invite ready. Share the code, link, or QR below.');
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
      <Text style={[styles.title, { color: tokens.textPrimary }]}>Invite workspace member</Text>
      <Text style={[styles.label, { color: tokens.textSecondary }]}>
        Every invite joins as a member. The owner keeps membership and workspace settings.
      </Text>

      <Pressable
        accessibilityRole="button"
        onPress={() => void handleGenerateInvite()}
        style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.sm }]}
      >
        <Text style={[styles.btnText, { color: tokens.onAccent }]}>
          Generate invite code and QR
        </Text>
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
            <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Share invite link</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Active invites</Text>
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
