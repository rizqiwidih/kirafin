import type { RawNfcCardScanPayload } from '@kirafin/core';
import { requireOptionalNativeModule } from 'expo-modules-core';

interface NativeKirafinNfcEmoneyModule {
  isNfcSupported: () => Promise<boolean>;
  isNfcEnabled: () => Promise<boolean>;
  openNfcSettings: () => Promise<boolean>;
  scanSingleCard: () => Promise<RawNfcCardScanPayload>;
  cancelScan: () => Promise<void>;
}

const NativeNfcBridge =
  requireOptionalNativeModule<NativeKirafinNfcEmoneyModule>('KirafinNfcEmoney');

export function isNativeNfcModuleLinked(): boolean {
  return NativeNfcBridge !== null;
}

export async function isNfcSupported(): Promise<boolean> {
  if (!NativeNfcBridge) return false;
  return NativeNfcBridge.isNfcSupported();
}

export async function isNfcEnabled(): Promise<boolean> {
  if (!NativeNfcBridge) return false;
  return NativeNfcBridge.isNfcEnabled();
}

export async function openNfcSettings(): Promise<boolean> {
  if (!NativeNfcBridge) return false;
  return NativeNfcBridge.openNfcSettings();
}

export async function scanSingleEmoneyCard(): Promise<RawNfcCardScanPayload> {
  if (!NativeNfcBridge) {
    throw new Error('NFC e-money scanning requires a compiled Android APK build.');
  }
  return NativeNfcBridge.scanSingleCard();
}

export async function cancelEmoneyScan(): Promise<void> {
  if (!NativeNfcBridge) return;
  await NativeNfcBridge.cancelScan();
}
