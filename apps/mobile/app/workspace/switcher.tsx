import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import type { MemberRole, PaydayWeekendShift, WorkspaceType } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ScreenHeader } from '../../src/components/v2/Headers';
import { WhiteBottomSheet } from '../../src/components/WhiteBottomSheet';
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

  function roleForWorkspace(workspaceId: string) {
    return (
      mobileRepository
        .listWorkspaceMembers(workspaceId)
        .find((member) => member.userId === user.id && !member.deletedAt)?.role ?? 'member'
    );
  }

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
      role: roleForWorkspace(ws.id) as MemberRole,
      baseCurrency: ws.baseCurrency,
      paydayDay: ws.paydayDay,
      paydayWeekendShift: ws.paydayWeekendShift as PaydayWeekendShift,
    }));
    setWorkspaces(updated, created.workspace.id);
    setShowCreateModal(false);
    setWsName('');
    await invalidate(created.workspace.id);
  }

  function handleDeleteWorkspace(workspaceId: string, name: string) {
    if (workspaces.length <= 1) {
      Alert.alert(
        locale === 'id' ? 'Workspace terakhir' : 'Last workspace',
        locale === 'id'
          ? 'Buat workspace lain dulu sebelum menghapus yang ini.'
          : 'Create another workspace before deleting this one.',
      );
      return;
    }
    const target = workspaces.find((workspace) => workspace.id === workspaceId);
    if (target?.role !== 'owner' || roleForWorkspace(workspaceId) !== 'owner') return;

    Alert.alert(
      locale === 'id' ? 'Hapus workspace?' : 'Delete workspace?',
      locale === 'id'
        ? `"${name}" akan dihapus dari perangkat dan cloud. Tindakan ini tidak bisa dibatalkan.`
        : `"${name}" will be removed from this device and the cloud. This cannot be undone.`,
      [
        { text: locale === 'id' ? 'Batal' : 'Cancel', style: 'cancel' },
        {
          text: locale === 'id' ? 'Hapus' : 'Delete',
          style: 'destructive',
          onPress: () => {
            mobileRepository.deleteWorkspaceWithOutbox(workspaceId);
            const remaining = mobileRepository.listWorkspaces().map((ws) => ({
              id: ws.id,
              name: ws.name,
              type: ws.type as WorkspaceType,
              role: roleForWorkspace(ws.id) as MemberRole,
              baseCurrency: ws.baseCurrency,
              paydayDay: ws.paydayDay,
              paydayWeekendShift: ws.paydayWeekendShift as PaydayWeekendShift,
            }));
            const nextActive =
              activeWorkspaceId === workspaceId ? remaining[0]?.id : activeWorkspaceId;
            setWorkspaces(remaining, nextActive ?? undefined);
            if (nextActive) {
              switchWorkspace(nextActive);
              void invalidate(nextActive);
              void syncActiveWorkspaceMobile(nextActive);
            }
          },
        },
      ],
    );
  }

  async function handleSignOut() {
    await signOutAndWipeLocalData(queryClient);
    mobileRepository.createWorkspaceWithDefaults({
      name: locale === 'id' ? 'Pribadi' : 'Personal',
      type: 'personal',
      locale,
      userId: 'offline-local-user',
    });
    const freshList = mobileRepository.listWorkspaces().map((ws) => ({
      id: ws.id,
      name: ws.name,
      type: ws.type as WorkspaceType,
      role: 'owner' as const,
      baseCurrency: ws.baseCurrency,
      paydayDay: ws.paydayDay,
      paydayWeekendShift: ws.paydayWeekendShift as PaydayWeekendShift,
    }));
    setWorkspaces(freshList, freshList[0]?.id);
    router.replace('/(auth)/login');
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <ScreenHeader
        title="Workspace"
        right={
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowCreateModal(true)}
            style={[
              styles.primaryBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.full },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>+ Buat Workspace</Text>
          </Pressable>
        }
      />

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
                borderRadius: radii.card,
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
            <View style={styles.wsActions}>
              {isCurrent ? (
                <Text style={[styles.activeBadge, { color: tokens.accentText }]}>Active</Text>
              ) : null}
              {ws.role === 'owner' && workspaces.length > 1 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Hapus ${ws.name}`}
                  onPress={(event) => {
                    event.stopPropagation();
                    handleDeleteWorkspace(ws.id, ws.name);
                  }}
                  style={[styles.deleteIconBtn, { borderColor: tokens.borderSubtle }]}
                >
                  <Trash2 size={17} color={tokens.expense} strokeWidth={2} />
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        );
      })}

      <View style={styles.actionsSection}>
        {activeRole === 'owner' ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/workspace/members')}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  borderRadius: radii.control,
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
                  borderRadius: radii.control,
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
              borderRadius: radii.control,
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
              borderRadius: radii.control,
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
              borderRadius: radii.control,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: tokens.expense }]}>
            Sign Out & Wipe Local Data
          </Text>
        </Pressable>
      </View>

      <WhiteBottomSheet
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Buat Workspace Baru"
        subtitle="Kelola anggaran pribadi, pasangan, atau keluarga."
        snapPoints={['50%', '72%']}
        scrollable={false}
      >
        <View style={{ gap: spacing.md }}>
          <BottomSheetTextInput
            value={wsName}
            onChangeText={setWsName}
            placeholder="Contoh: Keuangan Keluarga"
            placeholderTextColor={tokens.sheetTextSecondary}
            style={[
              styles.input,
              {
                backgroundColor: tokens.sheetSurface,
                borderColor: tokens.sheetBorder,
                color: tokens.sheetTextPrimary,
                borderRadius: radii.control,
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
                    backgroundColor: wsType === t ? tokens.accent : tokens.sheetSurface,
                    borderColor: wsType === t ? tokens.accent : tokens.sheetBorder,
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.btnText,
                    { color: wsType === t ? tokens.onAccent : tokens.sheetTextPrimary },
                  ]}
                >
                  {t === 'personal' ? 'Pribadi' : t === 'couple' ? 'Pasangan' : 'Keluarga'}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleCreateWorkspace()}
            style={[styles.modalBtn, { backgroundColor: tokens.accent, borderRadius: radii.full }]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>Buat Workspace</Text>
          </Pressable>
        </View>
      </WhiteBottomSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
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
  wsActions: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  deleteIconBtn: {
    width: TOUCH_TARGET_MIN_PX,
    height: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wsMeta: { fontSize: 12 },
  activeBadge: { fontSize: 12, fontWeight: '700' },
  actionsSection: { gap: spacing.xs, marginTop: 8 },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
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
