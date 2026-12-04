import {
  getDefaultIncludeInTotalBalance,
  getUiCopy,
  INDONESIAN_WALLET_PRESETS,
  type WalletPresetDefinition,
} from '@kirafin/core';
import {
  darkTheme,
  radii,
  spacing,
  TOUCH_TARGET_GAP_MIN_PX,
  TOUCH_TARGET_MIN_PX,
} from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { mobileRepository } from '../../src/db/repository';
import { useInvalidateWorkspace } from '../../src/hooks/useLedgerData';
import { pushUserProfileToCloud } from '../../src/services/syncEngine';
import { getNicknameInitials, usePreferencesStore, useSessionStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

const QUICK_WALLET_PRESETS = INDONESIAN_WALLET_PRESETS.slice(0, 9);

export default function OnboardingSetupScreen() {
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const storedNickname = usePreferencesStore((s) => s.nickname);
  const setNickname = usePreferencesStore((s) => s.setNickname);
  const invalidate = useInvalidateWorkspace();
  const copy = getUiCopy(locale);

  const [nameInput, setNameInput] = useState(storedNickname);
  const [selectedPreset, setSelectedPreset] = useState<WalletPresetDefinition | null>(
    QUICK_WALLET_PRESETS[0] ?? null,
  );
  const [openingBalanceText, setOpeningBalanceText] = useState('');

  const initials = getNicknameInitials(nameInput);

  async function handleContinue(skipWallet: boolean) {
    void triggerHaptic('medium');
    setNickname(nameInput.trim());
    void pushUserProfileToCloud();

    if (!skipWallet && selectedPreset && activeWorkspaceId) {
      const existingWallets = mobileRepository.listWallets({
        workspaceId: activeWorkspaceId,
        role: 'admin',
        userId: 'offline-local-user',
      });
      if (existingWallets.length === 0) {
        const openingMinor = Number.parseInt(openingBalanceText.replace(/[^0-9]/g, ''), 10) || 0;
        mobileRepository.createWallet({
          workspaceId: activeWorkspaceId,
          name: selectedPreset.label,
          type: selectedPreset.walletType,
          currencyCode: 'IDR',
          openingBalanceMinor: openingMinor,
          includeInTotalBalance: getDefaultIncludeInTotalBalance(selectedPreset.walletType),
          institutionCode: selectedPreset.institutionCode,
          colorToken: selectedPreset.colorToken,
          iconKey: selectedPreset.shortCode,
        });
        await invalidate(activeWorkspaceId);
      }
    }

    router.push('/onboarding/security');
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: darkTheme.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.avatarPreviewRow}>
            <View
              style={[
                styles.avatarCircle,
                { backgroundColor: darkTheme.avatarBg, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.avatarInitials, { color: darkTheme.avatarText }]}>
                {initials}
              </Text>
            </View>
            <View style={styles.titleBlock}>
              <Text style={[styles.title, { color: darkTheme.textPrimary }]}>
                {copy.onboarding.setupTitle}
              </Text>
              <Text style={[styles.subtitle, { color: darkTheme.textSecondary }]}>
                {copy.onboarding.setupSubtitle}
              </Text>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: darkTheme.textSecondary }]}>
              {copy.onboarding.nicknameLabel}
            </Text>
            <TextInput
              value={nameInput}
              onChangeText={setNameInput}
              placeholder={copy.onboarding.nicknamePlaceholder}
              placeholderTextColor={darkTheme.textMuted}
              maxLength={32}
              style={[
                styles.input,
                {
                  backgroundColor: darkTheme.surface,
                  borderColor: darkTheme.borderControl,
                  color: darkTheme.textPrimary,
                  borderRadius: radii.sm,
                },
              ]}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: darkTheme.textSecondary }]}>
              {copy.onboarding.firstWalletLabel}
            </Text>
            <View style={styles.presetGrid}>
              {QUICK_WALLET_PRESETS.map((preset) => {
                const selected = selectedPreset?.id === preset.id;
                return (
                  <Pressable
                    key={preset.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      void triggerHaptic('light');
                      setSelectedPreset(selected ? null : preset);
                    }}
                    style={[
                      styles.presetTile,
                      {
                        backgroundColor: selected ? darkTheme.surfaceElevated : darkTheme.surface,
                        borderColor: selected ? darkTheme.accent : darkTheme.borderSubtle,
                        borderRadius: radii.md,
                      },
                    ]}
                  >
                    <View style={styles.presetHeaderRow}>
                      <Text style={[styles.presetCode, { color: darkTheme.textPrimary }]}>
                        {preset.shortCode}
                      </Text>
                      {preset.hasAutoNotification ? (
                        <View
                          style={[styles.autoDot, { backgroundColor: darkTheme.autoCaptureDot }]}
                        />
                      ) : null}
                      {selected ? (
                        <Check size={14} color={darkTheme.accent} strokeWidth={2.5} />
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.presetName, { color: darkTheme.textSecondary }]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {selectedPreset ? (
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: darkTheme.textSecondary }]}>
                {copy.onboarding.openingBalanceLabel}
              </Text>
              <TextInput
                value={openingBalanceText}
                onChangeText={setOpeningBalanceText}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={darkTheme.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: darkTheme.surface,
                    borderColor: darkTheme.borderControl,
                    color: darkTheme.textPrimary,
                    borderRadius: radii.sm,
                    fontVariant: ['tabular-nums'],
                  },
                ]}
              />
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleContinue(false)}
            style={({ pressed }) => [
              styles.primaryBtn,
              {
                backgroundColor: darkTheme.accent,
                borderRadius: radii.full,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <Text style={[styles.primaryBtnText, { color: darkTheme.onAccent }]}>
              {copy.common.next}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => void handleContinue(true)}
            style={({ pressed }) => [
              styles.secondaryBtn,
              { borderRadius: radii.full, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: darkTheme.textSecondary }]}>
              {copy.onboarding.skipAndSetupLater}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: 24,
  },
  avatarPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 20,
  },
  titleBlock: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 22,
  },
  subtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 13,
    lineHeight: 19,
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 15,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TOUCH_TARGET_GAP_MIN_PX,
  },
  presetTile: {
    width: '31.5%',
    minHeight: 68,
    borderWidth: 1.5,
    padding: 10,
    justifyContent: 'space-between',
  },
  presetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  presetCode: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 12,
  },
  autoDot: {
    width: 6,
    height: 6,
    borderRadius: 9999,
  },
  presetName: {
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 12,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: 10,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  primaryBtnText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 16,
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  secondaryBtnText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 14,
    lineHeight: 20,
  },
});
