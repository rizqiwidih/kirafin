import type { WorkspaceType } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { useInvalidateWorkspace } from '../../src/hooks/useLedgerData';
import { signOutAndWipeLocalData } from '../../src/services/authSession';
import { syncActiveWorkspaceMobile } from '../../src/services/syncEngine';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

export default function WorkspaceSwitcherScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const invalidate = useInvalidateWorkspace();

  const workspaces = useSessionStore((s) => s.workspaces);
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const user = useSessionStore((s) => s.user);
  const switchWorkspace = useSessionStore((s) => s.switchWorkspace);
  const setWorkspaces = useSessionStore((s) => s.setWorkspaces);
  const locale = usePreferencesStore((s) => s.resolvedLocale);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [wsName, setWsName] = useState('');
  const [wsType, setWsType] = useState<WorkspaceType>('family');

  async function handleSelectWorkspace(workspaceId: string) {
    switchWorkspace(workspaceId);
    await invalidate(workspaceId);
    void syncActiveWorkspaceMobile(workspaceId);
    router.back();
  }

  async function handleCreateWorkspace() {
    if (!wsName.trim()) return;
    const created = mobileRepository.createWorkspaceWithDefaults({
      name: wsName.trim(),
      type: wsType,
      locale,
      userId: user.id,
    });
    mobileRepository.ensureCreatorMembership(created.workspace.id, user.id);

    const updated = mobileRepository.listWorkspaces().map((ws) => ({
      id: ws.id,
      name: ws.name,
      type: ws.type as WorkspaceType,
      role: 'admin' as const,
      baseCurrency: ws.baseCurrency,
      paydayDay: ws.paydayDay,
    }));
    setWorkspaces(updated, created.workspace.id);
    setShowCreateModal(false);
    setWsName('');
    await invalidate(created.workspace.id);
  }

  async function handleSignOut() {
    await signOutAndWipeLocalData(queryClient);
    router.replace('/(auth)/login');
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Workspaces</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowCreateModal(true)}
          style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.sm }]}
        >
          <Text style={[styles.btnText, { color: tokens.onAccent }]}>Create Workspace</Text>
        </Pressable>
      </View>

      {workspaces.map((ws) => {
        const isCurrent = ws.id === activeWorkspaceId;
        return (
          <Pressable
            key={ws.id}
            accessibilityRole="button"
            onPress={() => void handleSelectWorkspace(ws.id)}
            style={[
              styles.wsCard,
              {
                backgroundColor: tokens.surface,
                borderColor: isCurrent ? tokens.accentText : tokens.borderSubtle,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <View style={styles.wsInfo}>
              <Text style={[styles.wsName, { color: tokens.textPrimary }]}>{ws.name}</Text>
              <Text style={[styles.wsMeta, { color: tokens.textSecondary }]}>
                {ws.type.toUpperCase()} · Role: {ws.role} · {ws.baseCurrency}
              </Text>
            </View>
            {isCurrent ? (
              <Text style={[styles.activeBadge, { color: tokens.accentText }]}>Active</Text>
            ) : null}
          </Pressable>
        );
      })}

      <View style={styles.actionsSection}>
        {activeRole === 'admin' ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/workspace/members')}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                Manage Members & Child Wallets
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/workspace/invite')}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  borderRadius: radii.sm,
                },
              ]}
            >
              <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
                Invite Member (Code & QR)
              </Text>
            </Pressable>
          </>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/workspace/join')}
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderControl,
              borderRadius: radii.sm,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Join Workspace</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(auth)/login')}
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderControl,
              borderRadius: radii.sm,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: tokens.textPrimary }]}>
            {user.email ? `Cloud Account (${user.email})` : 'Sign In for Cloud Sync'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => void handleSignOut()}
          style={[
            styles.secondaryBtn,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.expense,
              borderRadius: radii.sm,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: tokens.expense }]}>
            Sign Out & Wipe Local Data
          </Text>
        </Pressable>
      </View>

      <Modal
        visible={showCreateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCreateModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.borderControl,
                borderRadius: radii.lg,
                padding: spacing.lg,
              },
            ]}
          >
            <Text style={[styles.title, { color: tokens.textPrimary }]}>Create Workspace</Text>
            <TextInput
              value={wsName}
              onChangeText={setWsName}
              placeholder="e.g. Family Budget"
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
            <View style={styles.typeRow}>
              {(['personal', 'couple', 'family'] as const).map((t) => (
                <Pressable
                  key={t}
                  accessibilityRole="button"
                  onPress={() => setWsType(t)}
                  style={[
                    styles.typeChip,
                    {
                      backgroundColor: wsType === t ? tokens.accent : tokens.surface,
                      borderColor: wsType === t ? tokens.accent : tokens.borderControl,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.btnText,
                      { color: wsType === t ? tokens.onAccent : tokens.textPrimary },
                    ]}
                  >
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.typeRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowCreateModal(false)}
                style={[
                  styles.modalBtn,
                  {
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderControl,
                    borderWidth: 1,
                    borderRadius: radii.sm,
                  },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleCreateWorkspace()}
                style={[
                  styles.modalBtn,
                  { backgroundColor: tokens.accent, borderRadius: radii.sm },
                ]}
              >
                <Text style={[styles.btnText, { color: tokens.onAccent }]}>Create</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700' },
  primaryBtn: { minHeight: TOUCH_TARGET_MIN_PX, paddingHorizontal: 14, justifyContent: 'center' },
  btnText: { fontSize: 13, fontWeight: '600' },
  wsCard: {
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  wsInfo: { gap: 4 },
  wsName: { fontSize: 16, fontWeight: '600' },
  wsMeta: { fontSize: 12 },
  activeBadge: { fontSize: 12, fontWeight: '700' },
  actionsSection: { gap: 10, marginTop: 8 },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  modalCard: { borderWidth: 1, gap: 12 },
  input: { minHeight: TOUCH_TARGET_MIN_PX, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  typeRow: { flexDirection: 'row', gap: TOUCH_TARGET_GAP_MIN_PX },
  typeChip: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
