import { getUiCopy, type ThemeMode } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import {
  Bell,
  BellRing,
  Bot,
  ChevronRight,
  Cloud,
  Download,
  FileSpreadsheet,
  HelpCircle,
  KeyRound,
  Languages,
  Tags,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { UpdateAvailableSheet } from '../../src/components/UpdateAvailableSheet';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { pushUserProfileToCloud } from '../../src/services/syncEngine';
import {
  checkForAppUpdate,
  getInstalledAppVersion,
  type UpdateReleaseInfo,
} from '../../src/services/updateService';
import {
  getNicknameInitials,
  useLockStore,
  usePreferencesStore,
  useSessionStore,
} from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

export default function SettingsHubScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const user = useSessionStore((s) => s.user);
  const hasConfiguredPin = useLockStore((s) => s.hasConfiguredPin);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const nickname = usePreferencesStore((s) => s.nickname);
  const setNickname = usePreferencesStore((s) => s.setNickname);
  const themeMode = usePreferencesStore((s) => s.themeMode);
  const setThemeMode = usePreferencesStore((s) => s.setThemeMode);

  const [nicknameDraft, setNicknameDraft] = useState(nickname);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateReleaseInfo | null>(null);

  const copy = getUiCopy(locale);
  const installedVersion = getInstalledAppVersion();
  const initials = getNicknameInitials(nicknameDraft || nickname, user.displayName);

  async function handleManualUpdateCheck() {
    if (checkingUpdate) return;
    void triggerHaptic('light');
    setCheckingUpdate(true);
    setUpdateMessage(copy.update.checking);
    const res = await checkForAppUpdate();
    setCheckingUpdate(false);
    if (res.status === 'update' && res.update) {
      setUpdateMessage(null);
      setAvailableUpdate(res.update);
    } else if (res.status === 'unavailable') {
      setUpdateMessage(copy.update.offlineOrUnavailable);
    } else {
      setUpdateMessage(copy.update.upToDate);
    }
  }

  const themeOptions: ReadonlyArray<{ readonly key: ThemeMode; readonly label: string }> = [
    { key: 'dark', label: copy.settingsHub.themeDark },
    { key: 'light', label: copy.settingsHub.themeLight },
    { key: 'system', label: copy.settingsHub.themeSystem },
  ];

  const rows = [
    {
      section: copy.settingsHub.profileSection,
      items: [
        {
          icon: Cloud,
          label: copy.settingsHub.accountAndSync,
          value: user.email || 'Offline',
          onPress: () => router.push('/(auth)/login'),
        },
        {
          icon: KeyRound,
          label: copy.settingsHub.pinAndBiometrics,
          value: hasConfiguredPin
            ? locale === 'id'
              ? 'PIN Aktif'
              : 'PIN Active'
            : locale === 'id'
              ? 'Belum diatur'
              : 'Not configured',
          onPress: () =>
            router.push(
              hasConfiguredPin
                ? { pathname: '/(auth)/pin-lock', params: { mode: 'manage' } }
                : '/(auth)/pin-lock',
            ),
        },
      ],
    },
    {
      section: copy.settingsHub.preferencesSection,
      items: [
        {
          icon: BellRing,
          label: copy.settingsHub.remindersAndTicker,
          value: '',
          onPress: () => router.push('/settings/reminders'),
        },
        {
          icon: Languages,
          label: copy.settingsHub.languageAndTone,
          value: locale.toUpperCase(),
          onPress: () => router.push('/settings/language-tone'),
        },
      ],
    },
    {
      section: copy.settingsHub.automationSection,
      items: [
        ...(Platform.OS === 'android'
          ? [
              {
                icon: Bell,
                label: copy.settingsHub.bankNotifRules,
                value: '',
                onPress: () => router.push('/notifications/rules'),
              },
            ]
          : []),
        {
          icon: Bot,
          label: copy.settingsHub.kiraAiProvider,
          value: '',
          onPress: () => router.push('/ai/settings'),
        },
      ],
    },
    {
      section: copy.settingsHub.workspaceSection,
      items: [
        {
          icon: Users,
          label: copy.settingsHub.workspacesAndMembers,
          value: '',
          onPress: () => router.push('/workspace/switcher'),
        },
        {
          icon: FileSpreadsheet,
          label: copy.settingsHub.importAndExport,
          value: '',
          onPress: () => router.push('/import-export'),
        },
        {
          icon: HelpCircle,
          label: locale === 'id' ? 'Bantuan dan legal' : 'Help and legal',
          value: '',
          onPress: () => router.push('/legal/help'),
        },
        {
          icon: UserRound,
          label: locale === 'id' ? 'Profil dan avatar' : 'Profile and avatar',
          value: '',
          onPress: () => router.push('/profile'),
        },
        {
          icon: Tags,
          label: locale === 'id' ? 'Gabung kategori' : 'Merge categories',
          value: '',
          onPress: () => router.push('/settings/categories'),
        },
        {
          icon: Trash2,
          label: locale === 'id' ? 'Hapus akun' : 'Delete account',
          value: '',
          onPress: () => router.push('/settings/delete-account'),
        },
      ],
    },
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={[
          styles.profileCard,
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderRadius: radii.md,
          },
        ]}
      >
        <View
          style={[
            styles.avatarCircle,
            { backgroundColor: tokens.avatarBg, borderRadius: radii.full },
          ]}
        >
          <Text style={[styles.avatarText, { color: tokens.avatarText }]}>{initials}</Text>
        </View>
        <View style={styles.profileInputs}>
          <Text style={[styles.profileLabel, { color: tokens.textSecondary }]}>
            {copy.onboarding.nicknameLabel}
          </Text>
          <View style={styles.nicknameRow}>
            <TextInput
              value={nicknameDraft}
              onChangeText={setNicknameDraft}
              onBlur={() => setNickname(nicknameDraft.trim())}
              onSubmitEditing={() => setNickname(nicknameDraft.trim())}
              placeholder={copy.onboarding.nicknamePlaceholder}
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.nicknameInput,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                  borderRadius: radii.sm,
                },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void triggerHaptic('success');
                setNickname(nicknameDraft.trim());
                void pushUserProfileToCloud();
              }}
              style={[
                styles.saveNameBtn,
                { backgroundColor: tokens.accent, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.saveNameText, { color: tokens.onAccent }]}>
                {copy.common.save}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.sectionBlock}>
        <Text style={[styles.sectionTitle, { color: tokens.textSecondary }]}>
          {copy.settingsHub.themeLabel}
        </Text>
        <View
          style={[
            styles.segmentBar,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.full,
            },
          ]}
        >
          {themeOptions.map((opt) => {
            const active = themeMode === opt.key;
            return (
              <Pressable
                key={opt.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  void triggerHaptic('light');
                  setThemeMode(opt.key);
                  void pushUserProfileToCloud();
                }}
                style={[
                  styles.segmentItem,
                  {
                    backgroundColor: active ? tokens.accent : 'transparent',
                    borderRadius: radii.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? tokens.onAccent : tokens.textSecondary },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {rows.map((group) => (
        <View key={group.section} style={styles.sectionBlock}>
          <Text style={[styles.sectionTitle, { color: tokens.textSecondary }]}>
            {group.section}
          </Text>
          <View
            style={[
              styles.groupCard,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.md,
              },
            ]}
          >
            {group.items.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Pressable
                  key={item.label}
                  accessibilityRole="button"
                  onPress={() => {
                    void triggerHaptic('light');
                    item.onPress();
                  }}
                  style={({ pressed }) => [
                    styles.menuRow,
                    idx > 0 ? { borderTopWidth: 1, borderTopColor: tokens.borderSubtle } : null,
                    { opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Icon size={18} color={tokens.accentText} strokeWidth={1.85} />
                  <Text style={[styles.menuLabel, { color: tokens.textPrimary }]}>
                    {item.label}
                  </Text>
                  {item.value ? (
                    <Text style={[styles.menuValue, { color: tokens.textMuted }]}>
                      {item.value}
                    </Text>
                  ) : null}
                  <ChevronRight size={16} color={tokens.textMuted} strokeWidth={2} />
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}

      <View style={styles.sectionBlock}>
        <Text style={[styles.sectionTitle, { color: tokens.textSecondary }]}>
          {copy.settingsHub.appSection}
        </Text>
        <View
          style={[
            styles.groupCard,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.md,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          <View style={styles.versionRow}>
            <Text style={[styles.menuLabel, { color: tokens.textPrimary }]}>
              {copy.update.currentVersionLabel}
            </Text>
            <Text style={[styles.versionValue, { color: tokens.textSecondary }]}>
              v{installedVersion}
            </Text>
          </View>

          {Platform.OS === 'android' ? (
            <Pressable
              accessibilityRole="button"
              disabled={checkingUpdate}
              onPress={() => void handleManualUpdateCheck()}
              style={({ pressed }) => [
                styles.updateBtn,
                {
                  backgroundColor: tokens.accent,
                  borderRadius: radii.full,
                  opacity: checkingUpdate ? 0.65 : pressed ? 0.88 : 1,
                },
              ]}
            >
              <Download size={16} color={tokens.onAccent} strokeWidth={2.2} />
              <Text style={[styles.updateBtnText, { color: tokens.onAccent }]}>
                {checkingUpdate ? copy.update.checking : copy.update.checkUpdates}
              </Text>
            </Pressable>
          ) : null}

          {updateMessage ? (
            <Text style={[styles.updateMessage, { color: tokens.textSecondary }]}>
              {updateMessage}
            </Text>
          ) : null}
        </View>
      </View>

      <UpdateAvailableSheet release={availableUpdate} onDismiss={() => setAvailableUpdate(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: spacing.md,
    gap: spacing.lg,
    paddingBottom: 48,
  },
  profileCard: {
    borderWidth: 1,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 18,
    fontWeight: '700',
  },
  profileInputs: {
    flex: 1,
    gap: 6,
  },
  profileLabel: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 12,
    fontWeight: '600',
  },
  nicknameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nicknameInput: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: 'SpaceGrotesk_500Medium',
    fontSize: 14,
  },
  saveNameBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveNameText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 13,
    fontWeight: '700',
  },
  sectionBlock: {
    gap: 8,
  },
  sectionTitle: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 4,
  },
  segmentBar: {
    flexDirection: 'row',
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 13,
    fontWeight: '700',
  },
  groupCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuRow: {
    minHeight: TOUCH_TARGET_MIN_PX + 8,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuLabel: {
    flex: 1,
    fontFamily: 'SpaceGrotesk_500Medium',
    fontSize: 14,
    fontWeight: '500',
  },
  menuValue: {
    fontFamily: 'SpaceGrotesk_500Medium',
    fontSize: 12,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  versionValue: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  updateBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  updateBtnText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 14,
    fontWeight: '700',
  },
  updateMessage: {
    fontFamily: 'SpaceGrotesk_400Regular',
    fontSize: 12,
    textAlign: 'center',
  },
});
