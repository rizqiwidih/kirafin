import type { MemberRole } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useInvalidateWorkspace, useWalletsQuery } from '../../src/hooks/useLedgerData';
import { useSessionStore } from '../../src/stores';

const ASSIGNABLE_ROLES: readonly MemberRole[] = ['admin', 'co_admin', 'child', 'viewer'];

export default function WorkspaceMembersScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const currentUser = useSessionStore((s) => s.user);
  const invalidate = useInvalidateWorkspace();

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const wallets = walletsQuery.data ?? [];

  const [members, setMembers] = useState(() =>
    activeWorkspaceId ? mobileRepository.listWorkspaceMembers(activeWorkspaceId) : [],
  );
  const [selectedChildUserId, setSelectedChildUserId] = useState<string | null>(null);
  const [assignedIds, setAssignedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!activeWorkspaceId) return;
    mobileRepository.ensureCreatorMembership(activeWorkspaceId, currentUser.id);
    setMembers(mobileRepository.listWorkspaceMembers(activeWorkspaceId));
  }, [activeWorkspaceId, currentUser.id]);

  function openChildWalletChecklist(childUserId: string) {
    if (!activeWorkspaceId) return;
    setSelectedChildUserId(childUserId);
    setAssignedIds(mobileRepository.listChildAssignedWalletIds(activeWorkspaceId, childUserId));
  }

  function toggleWalletAssignment(walletId: string) {
    setAssignedIds((prev) =>
      prev.includes(walletId) ? prev.filter((id) => id !== walletId) : [...prev, walletId],
    );
  }

  async function saveChildAssignments() {
    if (!activeWorkspaceId || !selectedChildUserId) return;
    mobileRepository.setChildWalletAssignments({
      workspaceId: activeWorkspaceId,
      userId: selectedChildUserId,
      walletIds: assignedIds,
      assignedBy: currentUser.id,
    });
    setSelectedChildUserId(null);
    await invalidate(activeWorkspaceId);
  }

  function handleRoleChange(memberId: string, role: MemberRole) {
    if (!activeWorkspaceId || activeRole !== 'admin') return;
    mobileRepository.updateMemberRole({ workspaceId: activeWorkspaceId, memberId, role });
    setMembers(mobileRepository.listWorkspaceMembers(activeWorkspaceId));
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <Text style={[styles.title, { color: tokens.textPrimary }]}>Workspace Members & Roles</Text>

      {members.length === 0 ? (
        <EmptyStateCard
          title="No members loaded"
          cause="Invite family members or sync with Supabase to view workspace members."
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
              Current Role: {member.role}
            </Text>

            {activeRole === 'admin' ? (
              <View style={styles.rolesRow}>
                {ASSIGNABLE_ROLES.map((r) => (
                  <Pressable
                    key={r}
                    accessibilityRole="button"
                    onPress={() => handleRoleChange(member.id, r)}
                    style={[
                      styles.roleChip,
                      {
                        backgroundColor: member.role === r ? tokens.accent : tokens.surfaceElevated,
                        borderColor: member.role === r ? tokens.accent : tokens.borderControl,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: member.role === r ? tokens.onAccent : tokens.textPrimary },
                      ]}
                    >
                      {r}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {activeRole === 'admin' && member.role === 'child' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => openChildWalletChecklist(member.userId)}
                style={[
                  styles.assignBtn,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: tokens.textPrimary }]}>
                  Assign Allowance Wallets
                </Text>
              </Pressable>
            ) : null}
          </View>
        ))
      )}

      {selectedChildUserId ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.surfaceElevated,
              borderColor: tokens.accentText,
              borderRadius: radii.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.memberTitle, { color: tokens.textPrimary }]}>
            Assigned Wallets for {selectedChildUserId}
          </Text>
          {wallets.map((w) => {
            const checked = assignedIds.includes(w.id);
            return (
              <Pressable
                key={w.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() => toggleWalletAssignment(w.id)}
                style={[
                  styles.walletRow,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: checked ? tokens.accent : tokens.borderControl,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: tokens.textPrimary }]}>
                  {checked ? '[Selected] ' : '[ ] '}
                  {w.name}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            onPress={() => void saveChildAssignments()}
            style={[styles.saveBtn, { backgroundColor: tokens.accent, borderRadius: radii.sm }]}
          >
            <Text style={[styles.chipText, { color: tokens.onAccent }]}>Save Wallet Access</Text>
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
  card: { borderWidth: 1, gap: 10 },
  memberTitle: { fontSize: 15, fontWeight: '600' },
  metaText: { fontSize: 12 },
  rolesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: TOUCH_TARGET_GAP_MIN_PX },
  roleChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  assignBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  walletRow: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  saveBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
