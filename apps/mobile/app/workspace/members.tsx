import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useInvalidateWorkspace } from '../../src/hooks/useLedgerData';
import { useSessionStore } from '../../src/stores';
import { canManageWorkspace } from '../../src/workspace/permissions';

export default function WorkspaceMembersScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const currentUser = useSessionStore((s) => s.user);
  const invalidate = useInvalidateWorkspace();

  const [members, setMembers] = useState(() =>
    activeWorkspaceId ? mobileRepository.listWorkspaceMembers(activeWorkspaceId) : [],
  );

  useEffect(() => {
    if (!activeWorkspaceId) return;
    mobileRepository.ensureCreatorMembership(activeWorkspaceId, currentUser.id);
    setMembers(mobileRepository.listWorkspaceMembers(activeWorkspaceId));
  }, [activeWorkspaceId, currentUser.id]);

  async function handleRemove(memberId: string) {
    if (!activeWorkspaceId || !canManageWorkspace(activeRole)) return;
    mobileRepository.removeMember({ workspaceId: activeWorkspaceId, memberId });
    setMembers(mobileRepository.listWorkspaceMembers(activeWorkspaceId));
    await invalidate(activeWorkspaceId);
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>Workspace members</Text>
      <Text style={[styles.metaText, { color: tokens.textSecondary }]}>
        One owner keeps membership, invites, and workspace settings. Members read and write the
        shared ledger.
      </Text>

      {members.length === 0 ? (
        <EmptyStateCard
          title="No members loaded"
          cause="Invite a member or sync with Supabase to view workspace membership."
        />
      ) : (
        members.map((member) => (
          <View
            key={member.id}
            style={[
              styles.card,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text style={[styles.memberTitle, { color: tokens.textPrimary }]}>
              User: {member.userId}
            </Text>
            <Text style={[styles.metaText, { color: tokens.textSecondary }]}>
              Role: {member.role}
            </Text>

            {canManageWorkspace(activeRole) && member.userId !== currentUser.id ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${member.userId}`}
                onPress={() => void handleRemove(member.id)}
                style={[styles.removeBtn, { borderColor: tokens.expense, borderRadius: radii.sm }]}
              >
                <Text style={[styles.btnText, { color: tokens.expense }]}>Remove member</Text>
              </Pressable>
            ) : null}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '700' },
  card: { borderWidth: 1, gap: 10 },
  memberTitle: { fontSize: 15, fontWeight: '600' },
  metaText: { fontSize: 12 },
  btnText: { fontSize: 13, fontWeight: '600' },
  removeBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
});
