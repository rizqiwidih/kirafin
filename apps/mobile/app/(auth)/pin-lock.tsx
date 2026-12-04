import { getUiCopy, type WorkspaceType } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Fingerprint, KeyRound, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { PIN_LENGTH } from '../../src/services/pinCrypto';
import {
  authenticateBiometric,
  clearStoredPin,
  isBiometricEnrolled,
  saveUserPin,
  setBiometricPreference,
  verifyStoredPin,
} from '../../src/services/pinSecurity';
import {
  useLockStore,
  usePreferencesStore,
  usePrivacyStore,
  useSessionStore,
} from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

const PIN_DOT_KEYS = ['dot-0', 'dot-1', 'dot-2', 'dot-3', 'dot-4', 'dot-5'] as const;

const PAD_ROWS: readonly (readonly string[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['BIO', '0', '⌫'],
];

export default function PinLockScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isLocked = useLockStore((s) => s.isLocked);
  const hasConfiguredPin = useLockStore((s) => s.hasConfiguredPin);
  const biometricsEnabled = useLockStore((s) => s.biometricsEnabled);
  const failedAttempts = useLockStore((s) => s.failedAttempts);
  const lockoutUntilMs = useLockStore((s) => s.lockoutUntilMs);
  const requiresFullReauth = useLockStore((s) => s.requiresFullReauth);
  const setPinConfigured = useLockStore((s) => s.setPinConfigured);
  const setBiometricsEnabled = useLockStore((s) => s.setBiometricsEnabled);
  const recordFailedAttempt = useLockStore((s) => s.recordFailedAttempt);
  const unlock = useLockStore((s) => s.unlock);
  const resetLockState = useLockStore((s) => s.resetLockState);
  const hideBalance = usePrivacyStore((s) => s.hideBalance);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const hasCompletedOnboarding = usePreferencesStore((s) => s.hasCompletedOnboarding);
  const userId = useSessionStore((s) => s.user.id);
  const setWorkspaces = useSessionStore((s) => s.setWorkspaces);
  const copy = getUiCopy(locale);

  const [pinEntry, setPinEntry] = useState('');
  const [setupFirstPin, setSetupFirstPin] = useState<string | null>(null);
  const [forceCreateMode, setForceCreateMode] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    void isBiometricEnrolled().then(setBiometricAvailable);
  }, []);

  useEffect(() => {
    if (!lockoutUntilMs || lockoutUntilMs <= nowMs) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [lockoutUntilMs, nowMs]);

  const cooldownSeconds = lockoutUntilMs
    ? Math.max(0, Math.ceil((lockoutUntilMs - nowMs) / 1000))
    : 0;

  const isManageView = !isLocked && hasConfiguredPin && !forceCreateMode && mode === 'manage';
  const isSetupMode = !hasConfiguredPin || forceCreateMode;
  const nextRoute = hasCompletedOnboarding ? '/(tabs)' : '/onboarding/security';
  const canNavigateBack = !isLocked && !isProcessing;

  function goBackCleanly() {
    if (isProcessing) return;
    if (forceCreateMode && hasConfiguredPin && mode === 'manage') {
      setForceCreateMode(false);
      setSetupFirstPin(null);
      setPinEntry('');
      setErrorMsg(null);
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(nextRoute);
  }

  async function handleBiometricUnlock() {
    if (
      !hasConfiguredPin ||
      !biometricsEnabled ||
      cooldownSeconds > 0 ||
      requiresFullReauth ||
      isProcessing
    ) {
      return;
    }
    const passed = await authenticateBiometric(
      locale === 'id' ? 'Buka kunci Kirafin' : 'Verify Kirafin access',
      locale === 'id' ? 'Gunakan PIN' : 'Use PIN',
    );
    if (passed) {
      void triggerHaptic('success');
      hideBalance();
      unlock();
      if (hasCompletedOnboarding) {
        router.replace('/(tabs)');
      } else {
        goBackCleanly();
      }
    }
  }

  async function handleCompletePin(completedPin: string) {
    if (isProcessing) return;
    if (isSetupMode) {
      if (!setupFirstPin) {
        void triggerHaptic('light');
        setSetupFirstPin(completedPin);
        setPinEntry('');
        setErrorMsg(null);
        return;
      }

      if (setupFirstPin !== completedPin) {
        void triggerHaptic('error');
        setSetupFirstPin(null);
        setPinEntry('');
        setErrorMsg(copy.pin.mismatchError);
        return;
      }

      setIsProcessing(true);
      try {
        await saveUserPin(completedPin);
        if (biometricAvailable) {
          await setBiometricPreference(true);
          setBiometricsEnabled(true);
        }
        void triggerHaptic('success');
        setPinConfigured(true);
        setForceCreateMode(false);
        hideBalance();
        unlock();
        if (hasCompletedOnboarding && router.canGoBack()) {
          router.back();
        } else {
          router.replace(nextRoute);
        }
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    if (cooldownSeconds > 0 || requiresFullReauth) {
      return;
    }

    setIsProcessing(true);
    try {
      const valid = await verifyStoredPin(completedPin);
      if (valid) {
        void triggerHaptic('success');
        hideBalance();
        unlock();
        if (!hasCompletedOnboarding && router.canGoBack()) {
          router.back();
        } else {
          router.replace(nextRoute);
        }
        return;
      }

      void triggerHaptic('error');
      recordFailedAttempt();
      setPinEntry('');
      setErrorMsg(copy.pin.wrongPinError);
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleResetPin() {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      await clearStoredPin();
      mobileRepository.clearAllLocalWorkspaceData();
      mobileRepository.createWorkspaceWithDefaults({
        name: locale === 'id' ? 'Pribadi' : 'Personal',
        type: 'personal',
        locale,
        userId,
      });
      const freshList = mobileRepository.listWorkspaces().map((ws) => ({
        id: ws.id,
        name: ws.name,
        type: ws.type as WorkspaceType,
        role: 'admin' as const,
        baseCurrency: ws.baseCurrency,
        paydayDay: ws.paydayDay,
      }));
      setWorkspaces(freshList, freshList[0]?.id);
      resetLockState();
      hideBalance();
      setSetupFirstPin(null);
      setPinEntry('');
      setErrorMsg(copy.pin.resetDone);
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleRemovePinLock() {
    if (isProcessing) return;
    setIsProcessing(true);
    try {
      await clearStoredPin();
      resetLockState();
      void triggerHaptic('success');
      goBackCleanly();
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleToggleBiometric(nextVal: boolean) {
    void triggerHaptic('light');
    await setBiometricPreference(nextVal);
    setBiometricsEnabled(nextVal);
  }

  function handlePadPress(key: string) {
    if (isProcessing) return;
    void triggerHaptic('light');
    if (key === 'BIO') {
      void handleBiometricUnlock();
      return;
    }
    if (key === '⌫') {
      setPinEntry((prev) => prev.slice(0, -1));
      return;
    }
    if (!isSetupMode && (cooldownSeconds > 0 || requiresFullReauth)) {
      return;
    }
    if (pinEntry.length >= PIN_LENGTH) return;
    const next = `${pinEntry}${key}`;
    setPinEntry(next);
    setErrorMsg(null);
    if (next.length === PIN_LENGTH) {
      void handleCompletePin(next);
    }
  }

  if (isManageView) {
    return (
      <SafeAreaView style={[styles.manageContainer, { backgroundColor: tokens.bg }]}>
        <View style={styles.topNav}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.pin.backLabel}
            onPress={goBackCleanly}
            style={[
              styles.backPill,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.full,
              },
            ]}
          >
            <ArrowLeft size={16} color={tokens.textPrimary} strokeWidth={2} />
            <Text style={[styles.backText, { color: tokens.textPrimary }]}>
              {copy.pin.backLabel}
            </Text>
          </Pressable>
        </View>

        <View style={styles.manageBody}>
          <Text style={[styles.manageTitle, { color: tokens.textPrimary }]}>
            {copy.pin.manageTitle}
          </Text>
          <Text style={[styles.manageSubtitle, { color: tokens.textSecondary }]}>
            {copy.pin.manageSubtitle}
          </Text>

          <View
            style={[
              styles.manageCard,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.md,
              },
            ]}
          >
            <View style={styles.manageRow}>
              <KeyRound size={20} color={tokens.accentText} strokeWidth={1.85} />
              <View style={styles.manageRowCopy}>
                <Text style={[styles.manageRowTitle, { color: tokens.textPrimary }]}>
                  {locale === 'id' ? 'Aktifkan Kunci PIN 6-Digit' : 'Enable 6-Digit PIN Lock'}
                </Text>
                <Text style={[styles.manageRowSub, { color: tokens.textMuted }]}>
                  {locale === 'id'
                    ? 'Matikan sakelar ini jika tidak ingin diminta PIN saat membuka app.'
                    : 'Turn off to open the app without entering a PIN.'}
                </Text>
              </View>
              <Switch
                value={hasConfiguredPin}
                disabled={isProcessing}
                onValueChange={(nextVal) => {
                  if (!nextVal) {
                    void handleRemovePinLock();
                  }
                }}
                trackColor={{ false: tokens.borderControl, true: tokens.accent }}
                thumbColor={tokens.textPrimary}
              />
            </View>

            <View
              style={[styles.manageRow, { borderTopWidth: 1, borderTopColor: tokens.borderSubtle }]}
            >
              <Fingerprint size={20} color={tokens.accentText} strokeWidth={1.85} />
              <View style={styles.manageRowCopy}>
                <Text style={[styles.manageRowTitle, { color: tokens.textPrimary }]}>
                  {copy.pin.biometricLabel}
                </Text>
                {!biometricAvailable ? (
                  <Text style={[styles.manageRowSub, { color: tokens.textMuted }]}>
                    {copy.pin.biometricUnavailable}
                  </Text>
                ) : null}
              </View>
              <Switch
                value={biometricsEnabled && biometricAvailable}
                disabled={!biometricAvailable}
                onValueChange={(val) => void handleToggleBiometric(val)}
                trackColor={{ false: tokens.borderControl, true: tokens.accent }}
                thumbColor={tokens.textPrimary}
              />
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void triggerHaptic('light');
                setForceCreateMode(true);
                setSetupFirstPin(null);
                setPinEntry('');
                setErrorMsg(null);
              }}
              style={[styles.manageRow, { borderTopWidth: 1, borderTopColor: tokens.borderSubtle }]}
            >
              <KeyRound size={20} color={tokens.accentText} strokeWidth={1.85} />
              <Text style={[styles.manageRowTitle, { color: tokens.textPrimary, flex: 1 }]}>
                {copy.pin.changePin}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => void handleRemovePinLock()}
              style={[styles.manageRow, { borderTopWidth: 1, borderTopColor: tokens.borderSubtle }]}
            >
              <Trash2 size={20} color={tokens.expense} strokeWidth={1.85} />
              <Text style={[styles.manageRowTitle, { color: tokens.expense, flex: 1 }]}>
                {copy.pin.removePin}
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const titleText = isSetupMode
    ? setupFirstPin
      ? copy.pin.confirmTitle
      : copy.pin.createTitle
    : copy.pin.unlockTitle;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tokens.bg, padding: spacing.lg }]}>
      <View style={styles.topNavFull}>
        {canNavigateBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.pin.backLabel}
            onPress={goBackCleanly}
            style={[
              styles.backPill,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderRadius: radii.full,
              },
            ]}
          >
            <ArrowLeft size={16} color={tokens.textPrimary} strokeWidth={2} />
            <Text style={[styles.backText, { color: tokens.textPrimary }]}>
              {copy.pin.backLabel}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.topSpacer} />
        )}
      </View>

      <View style={styles.header}>
        <Text style={[styles.wordmark, { color: tokens.accentText }]}>Kirafin</Text>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{titleText}</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          {isSetupMode ? copy.pin.setupSubtitle : copy.pin.unlockSubtitle}
        </Text>
      </View>

      <View style={styles.dotsSection}>
        <View style={styles.dotsRow} accessibilityLabel={`Entered ${pinEntry.length} of 6 digits`}>
          {PIN_DOT_KEYS.map((dotKey, idx) => {
            const filled = idx < pinEntry.length;
            return (
              <View
                key={dotKey}
                style={[
                  styles.dot,
                  {
                    borderColor: filled ? tokens.accent : tokens.borderControl,
                    backgroundColor: filled ? tokens.accent : 'transparent',
                  },
                ]}
              />
            );
          })}
        </View>

        {isProcessing ? (
          <View style={styles.processingRow}>
            <ActivityIndicator size="small" color={tokens.accent} />
            <Text style={[styles.processingText, { color: tokens.textSecondary }]}>
              {isSetupMode ? copy.pin.savingLabel : copy.pin.verifyingLabel}
            </Text>
          </View>
        ) : null}
      </View>

      {cooldownSeconds > 0 && !isSetupMode ? (
        <Text style={[styles.errorText, { color: tokens.warning }]}>
          {copy.pin.cooldownPrefix} {cooldownSeconds}s.
        </Text>
      ) : null}

      {requiresFullReauth && !isSetupMode ? (
        <View style={styles.recoveryBox}>
          <Text style={[styles.errorText, { color: tokens.expense }]}>
            {copy.pin.maxAttemptsError}
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={isProcessing}
            onPress={() => void handleResetPin()}
            style={[
              styles.recoveryButton,
              { backgroundColor: tokens.accent, borderRadius: radii.full },
            ]}
          >
            <Text style={[styles.recoveryButtonText, { color: tokens.onAccent }]}>
              {copy.pin.resetButton}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {errorMsg ? (
        <Text style={[styles.errorText, { color: tokens.expense }]}>
          {errorMsg}
          {!isSetupMode && failedAttempts > 0 ? ` (${failedAttempts})` : ''}
        </Text>
      ) : null}

      <View style={styles.padContainer}>
        {PAD_ROWS.map((row) => (
          <View key={row.join('-')} style={styles.padRow}>
            {row.map((key) => {
              const showBio = key === 'BIO';
              const disabledBio =
                showBio &&
                (isSetupMode || !hasConfiguredPin || !biometricsEnabled || !biometricAvailable);
              const disabled = isProcessing || disabledBio;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={showBio ? 'Biometrik' : `PIN digit ${key}`}
                  disabled={disabled}
                  onPress={() => handlePadPress(key)}
                  style={({ pressed }) => [
                    styles.padButton,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderControl,
                      borderRadius: radii.full,
                      opacity: disabled ? 0.35 : pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.padText, { color: tokens.textPrimary }]}>
                    {showBio ? 'Bio' : key}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  manageContainer: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topNavFull: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  topSpacer: {
    height: TOUCH_TARGET_MIN_PX,
  },
  backPill: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
  },
  manageBody: {
    gap: spacing.md,
  },
  manageTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 24,
  },
  manageSubtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 14,
    lineHeight: 20,
  },
  manageCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  manageRow: {
    minHeight: TOUCH_TARGET_MIN_PX + 12,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  manageRowCopy: {
    flex: 1,
    gap: 2,
  },
  manageRowTitle: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 15,
  },
  manageRowSub: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 12,
  },
  header: {
    alignItems: 'center',
    gap: 8,
  },
  wordmark: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 16,
  },
  title: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 22,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  dotsSection: {
    alignItems: 'center',
    gap: 10,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
    marginVertical: spacing.sm,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 999,
    borderWidth: 2,
  },
  processingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  processingText: {
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 13,
  },
  errorText: {
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 13,
    textAlign: 'center',
  },
  recoveryBox: {
    alignItems: 'center',
    gap: 10,
  },
  recoveryButton: {
    minHeight: 44,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  recoveryButtonText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 14,
  },
  padContainer: {
    gap: 14,
    width: '100%',
    maxWidth: 280,
    marginBottom: spacing.md,
  },
  padRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: TOUCH_TARGET_GAP_MIN_PX,
  },
  padButton: {
    width: 68,
    height: 68,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  padText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
});
