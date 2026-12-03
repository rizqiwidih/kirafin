import {
  classifyNfcError,
  type EmoneyNfcErrorCode,
  type RawNfcCardScanPayload,
} from '@kirafin/core';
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

export class EmoneyNfcScanError extends Error {
  readonly code: EmoneyNfcErrorCode;

  constructor(code: EmoneyNfcErrorCode, message: string) {
    super(message);
    this.name = 'EmoneyNfcScanError';
    this.code = code;
  }
}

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
    throw new EmoneyNfcScanError(
      'ERR_NFC_UNSUPPORTED',
      'NFC e-money scanning requires a compiled Android APK build.',
    );
  }
  try {
    return await NativeNfcBridge.scanSingleCard();
  } catch (err) {
    const code = classifyNfcError(err);
    const msg = err instanceof Error ? err.message : 'Failed to scan NFC card.';
    throw new EmoneyNfcScanError(code, msg);
  } finally {
    await cancelEmoneyScan().catch(() => {});
  }
}

export async function cancelEmoneyScan(): Promise<void> {
  if (!NativeNfcBridge) return;
  await NativeNfcBridge.cancelScan();
}
