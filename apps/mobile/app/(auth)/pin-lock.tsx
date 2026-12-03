import { radii, spacing, TOUCH_TARGET_GAP_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import { useLockStore, usePreferencesStore, usePrivacyStore } from '../../src/stores';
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

  const [pinEntry, setPinEntry] = useState('');
  const [setupFirstPin, setSetupFirstPin] = useState<string | null>(null);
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
  const isSetupMode = !hasConfiguredPin;

  const hasCompletedOnboarding = usePreferencesStore((s) => s.hasCompletedOnboarding);
  const nextRoute = hasCompletedOnboarding ? '/(tabs)' : '/onboarding/security';

  async function handleBiometricUnlock() {
    if (!hasConfiguredPin || !biometricsEnabled || cooldownSeconds > 0 || requiresFullReauth) {
      return;
    }
    const passed = await authenticateBiometric('Buka kunci Kirafin');
    if (passed) {
      void triggerHaptic('success');
      hideBalance();
      unlock();
      router.replace(nextRoute);
    }
  }

  async function handleCompletePin(completedPin: string) {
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
        setErrorMsg('PIN tidak cocok. Masukkan PIN 6-digit baru.');
        return;
      }

      await saveUserPin(completedPin);
      if (biometricAvailable) {
        await setBiometricPreference(true);
        setBiometricsEnabled(true);
      }
      void triggerHaptic('success');
      setPinConfigured(true);
      hideBalance();
      unlock();
      router.replace(nextRoute);
      return;
    }

    if (cooldownSeconds > 0 || requiresFullReauth) {
      return;
    }

    const valid = await verifyStoredPin(completedPin);
    if (valid) {
      void triggerHaptic('success');
      hideBalance();
      unlock();
      router.replace(nextRoute);
      return;
    }

    void triggerHaptic('error');
    recordFailedAttempt();
    setPinEntry('');
    setErrorMsg('PIN salah. Periksa kembali lalu coba lagi.');
  }

  async function handleResetPin() {
    await clearStoredPin();
    mobileRepository.clearAllLocalWorkspaceData();
    resetLockState();
    hideBalance();
    setSetupFirstPin(null);
    setPinEntry('');
    setErrorMsg('Local PIN cleared. Set a new 6-digit PIN.');
  }

  function handlePadPress(key: string) {
    void triggerHaptic('light');
    if (key === 'BIO') {
      void handleBiometricUnlock();
      return;
    }
    if (key === '⌫') {
      setPinEntry((prev) => prev.slice(0, -1));
      return;
    }
    if (cooldownSeconds > 0 || requiresFullReauth) {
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

  const titleText = isSetupMode
    ? setupFirstPin
      ? 'Confirm your 6-digit PIN'
      : 'Create a 6-digit PIN'
    : 'Enter your Kirafin PIN';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tokens.bg, padding: spacing.lg }]}>
      <View style={styles.header}>
        <Text style={[styles.wordmark, { color: tokens.accentText }]}>Kirafin</Text>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{titleText}</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          {isSetupMode
            ? 'Balances stay masked on launch until you unlock.'
            : 'Verify your identity to access your local ledger.'}
        </Text>
      </View>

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

      {cooldownSeconds > 0 ? (
        <Text style={[styles.errorText, { color: tokens.warning }]}>
          Too many attempts. Wait {cooldownSeconds}s before trying again.
        </Text>
      ) : null}

      {requiresFullReauth ? (
        <View style={styles.recoveryBox}>
          <Text style={[styles.errorText, { color: tokens.expense }]}>
            Maximum PIN attempts exceeded. Reset PIN to continue.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleResetPin()}
            style={[
              styles.recoveryButton,
              { backgroundColor: tokens.accent, borderRadius: radii.sm },
            ]}
          >
            <Text style={[styles.recoveryButtonText, { color: tokens.onAccent }]}>
              Reset PIN & Local Data
            </Text>
          </Pressable>
        </View>
      ) : null}

      {errorMsg ? (
        <Text style={[styles.errorText, { color: tokens.expense }]}>
          {errorMsg} ({failedAttempts} attempts)
        </Text>
      ) : null}

      <View style={styles.padContainer}>
        {PAD_ROWS.map((row) => (
          <View key={row.join('-')} style={styles.padRow}>
            {row.map((key) => {
              const showBio = key === 'BIO';
              const disabledBio =
                showBio && (!hasConfiguredPin || !biometricsEnabled || !biometricAvailable);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={showBio ? 'Unlock with Biometrics' : `PIN digit ${key}`}
                  disabled={disabledBio}
                  onPress={() => handlePadPress(key)}
                  style={({ pressed }) => [
                    styles.padButton,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: tokens.borderControl,
                      borderRadius: radii.full,
                      opacity: disabledBio ? 0.35 : pressed ? 0.75 : 1,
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
  header: {
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.lg,
  },
  wordmark: {
    fontSize: 16,
    fontWeight: '700',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
    marginVertical: spacing.md,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 999,
    borderWidth: 2,
  },
  errorText: {
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '500',
  },
  recoveryBox: {
    alignItems: 'center',
    gap: 10,
  },
  recoveryButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  recoveryButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  padContainer: {
    gap: 14,
    width: '100%',
    maxWidth: 280,
    marginBottom: spacing.lg,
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
    fontSize: 20,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
