import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import {
  hashPinWithSaltAsync,
  type StoredPinPayload,
  verifyPinAgainstPayloadAsync,
} from './pinCrypto';

const PIN_STORAGE_KEY = 'kirafin_pin_hash_v1';
const BIOMETRIC_PREF_KEY = 'kirafin_biometrics_enabled_v1';

export async function saveUserPin(pin: string): Promise<void> {
  const payload = await hashPinWithSaltAsync(pin);
  await SecureStore.setItemAsync(PIN_STORAGE_KEY, JSON.stringify(payload), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function hasStoredPin(): Promise<boolean> {
  const raw = await SecureStore.getItemAsync(PIN_STORAGE_KEY);
  return Boolean(raw);
}

export async function verifyStoredPin(pin: string): Promise<boolean> {
  const raw = await SecureStore.getItemAsync(PIN_STORAGE_KEY);
  if (!raw) return false;
  try {
    const payload = JSON.parse(raw) as StoredPinPayload;
    return await verifyPinAgainstPayloadAsync(pin, payload);
  } catch {
    return false;
  }
}

export async function clearStoredPin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_STORAGE_KEY);
  await SecureStore.deleteItemAsync(BIOMETRIC_PREF_KEY);
}

export async function setBiometricPreference(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(BIOMETRIC_PREF_KEY, enabled ? '1' : '0');
}

export async function getBiometricPreference(): Promise<boolean> {
  const value = await SecureStore.getItemAsync(BIOMETRIC_PREF_KEY);
  return value === '1';
}

export async function isBiometricEnrolled(): Promise<boolean> {
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  if (!hasHardware) return false;
  return LocalAuthentication.isEnrolledAsync();
}

export async function authenticateBiometric(
  promptMessage: string,
  cancelLabel = 'Gunakan PIN',
): Promise<boolean> {
  const enrolled = await isBiometricEnrolled();
  if (!enrolled) return false;
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel,
    disableDeviceFallback: true,
  });
  return result.success;
}
