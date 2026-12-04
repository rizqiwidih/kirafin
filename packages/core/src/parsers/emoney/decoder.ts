import type { EmoneyIssuer } from '../../types/domain';

export type EmoneyNfcErrorCode =
  | 'ERR_NFC_DISABLED'
  | 'ERR_NFC_UNSUPPORTED'
  | 'ERR_TAG_LOST'
  | 'ERR_FLAZZ_GEN1_ENCRYPTED'
  | 'ERR_UNSUPPORTED_CARD'
  | 'ERR_NFC_READ';

export interface RawNfcParsedHistoryItem {
  readonly type: 'expense' | 'income';
  readonly amountMinor: number;
  readonly balanceAfterMinor?: number | null | undefined;
  readonly occurredAtIso: string;
  readonly terminalId?: string | null | undefined;
}

export interface RawNfcCardScanPayload {
  readonly uidHex: string;
  readonly tech: 'isodep' | 'felica';
  readonly issuerHint?: EmoneyIssuer;
  readonly panHex?: string;
  readonly balanceResponseHex: string;
  readonly historyResponsesHex?: readonly string[];
  readonly parsedHistoryItems?: readonly RawNfcParsedHistoryItem[];
  readonly scannedAtIso?: string;
}

export interface DecodedEmoneyHistoryEntry {
  readonly index: number;
  readonly type: 'expense' | 'income';
  readonly amountMinor: number;
  readonly balanceAfterMinor: number | null;
  readonly merchantLabel: string;
  readonly occurredAtIso: string;
  readonly dedupeHash: string;
}

export interface DecodedEmoneyScanResult {
  readonly issuer: EmoneyIssuer;
  readonly cardUidHash: string;
  readonly cardLast4: string | null;
  readonly balanceMinor: number;
  readonly historySupported: boolean;
  readonly historyEntries: readonly DecodedEmoneyHistoryEntry[];
  readonly scannedAtIso: string;
}

export interface EmoneySyncPreview {
  readonly issuer: EmoneyIssuer;
  readonly cardUidHash: string;
  readonly cardLast4: string | null;
  readonly previousBalanceMinor: number;
  readonly currentBalanceMinor: number;
  readonly transactionsToRecord: ReadonlyArray<{
    readonly type: 'expense' | 'income' | 'adjustment';
    readonly amountMinor: number;
    readonly adjustmentDirection: 'in' | 'out' | null;
    readonly merchantName: string;
    readonly note: string;
    readonly occurredAtIso: string;
    readonly dedupeHash: string;
  }>;
  readonly usedBalanceDeltaFallback: boolean;
}

export function classifyNfcError(err: unknown): EmoneyNfcErrorCode {
  const raw =
    err instanceof Error
      ? `${(err as { code?: string }).code ?? ''} ${err.message}`
      : String(err ?? '');
  const upper = raw.toUpperCase();
  if (upper.includes('ERR_NFC_DISABLED') || upper.includes('DISABLED')) {
    return 'ERR_NFC_DISABLED';
  }
  if (upper.includes('ERR_NFC_UNSUPPORTED') || upper.includes('NO NFC HARDWARE')) {
    return 'ERR_NFC_UNSUPPORTED';
  }
  if (
    upper.includes('ERR_TAG_LOST') ||
    upper.includes('TAGLOST') ||
    upper.includes('TAG WAS LOST') ||
    upper.includes('MOVED') ||
    upper.includes('TERLEPAS')
  ) {
    return 'ERR_TAG_LOST';
  }
  if (upper.includes('ERR_FLAZZ_GEN1_ENCRYPTED') || upper.includes('FLAZZ_GEN1_ENCRYPTED')) {
    return 'ERR_FLAZZ_GEN1_ENCRYPTED';
  }
  if (
    upper.includes('ERR_UNSUPPORTED_CARD') ||
    upper.includes('UNRECOGNIZED') ||
    upper.includes('UNSUPPORTED CARD') ||
    upper.includes('UNSUPPORTED SMARTCARD')
  ) {
    return 'ERR_UNSUPPORTED_CARD';
  }
  return 'ERR_NFC_READ';
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function readUint32Le(bytes: Uint8Array, offset: number): number {
  const b0 = bytes[offset] ?? 0;
  const b1 = bytes[offset + 1] ?? 0;
  const b2 = bytes[offset + 2] ?? 0;
  const b3 = bytes[offset + 3] ?? 0;
  return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0;
}

function readUint32Be(bytes: Uint8Array, offset: number): number {
  const b0 = bytes[offset] ?? 0;
  const b1 = bytes[offset + 1] ?? 0;
  const b2 = bytes[offset + 2] ?? 0;
  const b3 = bytes[offset + 3] ?? 0;
  return ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
}

function readUint24Be(bytes: Uint8Array, offset: number): number {
  const b0 = bytes[offset] ?? 0;
  const b1 = bytes[offset + 1] ?? 0;
  const b2 = bytes[offset + 2] ?? 0;
  return ((b0 << 16) | (b1 << 8) | b2) >>> 0;
}

// Deterministic 64-bit FNV-1a double hex hash so @kirafin/core avoids Node crypto imports.
export function hashNormalizedSignature(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function stripIsoDepStatusTrailer(bytes: Uint8Array): Uint8Array {
  if (bytes.length >= 2) {
    const sw1 = bytes[bytes.length - 2];
    const sw2 = bytes[bytes.length - 1];
    if ((sw1 === 0x90 && sw2 === 0x00) || sw1 === 0x91 || sw1 === 0x61) {
      return bytes.slice(0, bytes.length - 2);
    }
  }
  return bytes;
}

function extractPanLast4(panHex: string | undefined, uidHex: string): string | null {
  const digits = (panHex ?? '').replace(/\D/g, '');
  if (digits.length >= 4) {
    return digits.slice(-4);
  }
  const cleanUid = uidHex.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  return cleanUid.length >= 4 ? cleanUid.slice(-4) : null;
}

function parseChipHistoryRecords(params: {
  readonly issuer: EmoneyIssuer;
  readonly cardUidHash: string;
  readonly historyResponsesHex: readonly string[];
  readonly fallbackIso: string;
}): DecodedEmoneyHistoryEntry[] {
  const entries: DecodedEmoneyHistoryEntry[] = [];
  for (let i = 0; i < params.historyResponsesHex.length; i += 1) {
    const rawHex = params.historyResponsesHex[i];
    if (!rawHex) continue;
    const raw = stripIsoDepStatusTrailer(hexToBytes(rawHex));
    if (raw.length < 8) continue;

    // Normalized chip log frame: [typeByte(1), amount3/4, balanceAfter4, seqOrTs...]
    const opTag = raw[0] ?? 0;
    const isTopup = opTag === 0x01 || opTag === 0x10;
    const amountMinor = raw.length >= 12 ? readUint32Le(raw, 1) : readUint24Be(raw, 1);
    if (amountMinor <= 0 || !Number.isSafeInteger(amountMinor)) continue;

    const balanceAfterMinor = raw.length >= 12 ? readUint32Le(raw, 5) : null;
    const seqHex = Array.from(raw.slice(-4))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const occurredAtIso = params.fallbackIso;
    const dedupeHash = hashNormalizedSignature(
      `${params.cardUidHash}:${params.issuer}:${seqHex}:${amountMinor}:${isTopup ? 'in' : 'out'}`,
    );

    entries.push({
      index: i,
      type: isTopup ? 'income' : 'expense',
      amountMinor,
      balanceAfterMinor,
      merchantLabel: isTopup ? 'E-Money Top-Up' : 'E-Money Tap Payment',
      occurredAtIso,
      dedupeHash,
    });
  }
  return entries;
}

function decodeIsoDepBalance(issuer: EmoneyIssuer, balData: Uint8Array): number {
  if (balData.length < 3) {
    return 0;
  }

  if (issuer === 'bca_flazz') {
    if (balData.length === 3) {
      return readUint24Be(balData, 0);
    }
    // Flazz Gen 1 returns 4-byte BE balance; Gen 2 DESFire GetValue returns 4-byte LE when SW was 91 00,
    // or 4-byte BE on ISO READ PURSE (805C). Check both bounds cleanly with sensible rupiah ceiling.
    const beVal = readUint32Be(balData, balData.length - 4);
    if (beVal <= 20_000_000) {
      return beVal;
    }
    const leVal = readUint32Le(balData, 0);
    return leVal <= 20_000_000 ? leVal : beVal;
  }

  if (issuer === 'bni_tapcash') {
    // Full CEPAS purse record (>= 16 bytes) places 3-byte BE purse balance at bytes [2..4].
    if (balData.length >= 16) {
      return readUint24Be(balData, 2);
    }
    return balData.length >= 4 ? readUint32Be(balData, 0) : readUint24Be(balData, 0);
  }

  if (issuer === 'jakcard') {
    return balData.length >= 4 ? readUint32Be(balData, 0) : readUint24Be(balData, 0);
  }

  // Mandiri e-money, BRI BRIZZI, and MegaCash use 4-byte little-endian unsigned balance.
  if (balData.length >= 4) {
    return readUint32Le(balData, 0);
  }
  return readUint24Be(balData, 0);
}

function buildParsedHistoryEntries(params: {
  readonly issuer: EmoneyIssuer;
  readonly cardUidHash: string;
  readonly parsedHistoryItems?: readonly RawNfcParsedHistoryItem[] | undefined;
  readonly historyResponsesHex: readonly string[];
  readonly fallbackIso: string;
}): DecodedEmoneyHistoryEntry[] {
  if (params.parsedHistoryItems && params.parsedHistoryItems.length > 0) {
    return params.parsedHistoryItems
      .filter((item) => item.amountMinor > 0 && Number.isSafeInteger(item.amountMinor))
      .map((item, idx) => {
        const isTopup = item.type === 'income';
        const terminalClean = item.terminalId?.trim();
        const dedupeHash = hashNormalizedSignature(
          `${params.cardUidHash}:${params.issuer}:${item.occurredAtIso}:${item.amountMinor}:${item.type}:${terminalClean ?? ''}`,
        );
        return {
          index: idx,
          type: item.type,
          amountMinor: item.amountMinor,
          balanceAfterMinor: item.balanceAfterMinor ?? null,
          merchantLabel: isTopup
            ? terminalClean
              ? `Top-Up · ${terminalClean}`
              : 'Top-Up e-money'
            : terminalClean
              ? `Tap · ${terminalClean}`
              : 'Transaksi e-money',
          occurredAtIso: item.occurredAtIso || params.fallbackIso,
          dedupeHash,
        };
      });
  }
  return parseChipHistoryRecords({
    issuer: params.issuer,
    cardUidHash: params.cardUidHash,
    historyResponsesHex: params.historyResponsesHex,
    fallbackIso: params.fallbackIso,
  });
}

export function decodeIndonesianEmoneyScan(
  payload: RawNfcCardScanPayload,
): DecodedEmoneyScanResult {
  const scannedAtIso = payload.scannedAtIso ?? new Date().toISOString();
  const normalizedUid = payload.uidHex.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  const cardUidHash = hashNormalizedSignature(`emoney:${normalizedUid}`);
  const cardLast4 = extractPanLast4(payload.panHex, normalizedUid);

  if (payload.tech === 'felica') {
    const issuer: EmoneyIssuer = payload.issuerHint ?? 'kmt_commuter';
    const blockBytes = hexToBytes(payload.balanceResponseHex);
    // KMT Commuter / FeliCa Block 0 bytes [8..11] or [0..3] little-endian balance.
    const balanceMinor =
      blockBytes.length >= 12
        ? readUint32Le(blockBytes, 8)
        : blockBytes.length >= 4
          ? readUint32Le(blockBytes, 0)
          : 0;
    const historyEntries = buildParsedHistoryEntries({
      issuer,
      cardUidHash,
      parsedHistoryItems: payload.parsedHistoryItems,
      historyResponsesHex: payload.historyResponsesHex ?? [],
      fallbackIso: scannedAtIso,
    });
    return {
      issuer,
      cardUidHash,
      cardLast4,
      balanceMinor,
      historySupported: historyEntries.length > 0,
      historyEntries,
      scannedAtIso,
    };
  }

  const issuer: EmoneyIssuer = payload.issuerHint ?? 'mandiri_emoney';
  const balData = stripIsoDepStatusTrailer(hexToBytes(payload.balanceResponseHex));
  const balanceMinor = decodeIsoDepBalance(issuer, balData);

  const historyEntries = buildParsedHistoryEntries({
    issuer,
    cardUidHash,
    parsedHistoryItems: payload.parsedHistoryItems,
    historyResponsesHex: payload.historyResponsesHex ?? [],
    fallbackIso: scannedAtIso,
  });

  return {
    issuer,
    cardUidHash,
    cardLast4,
    balanceMinor,
    historySupported: historyEntries.length > 0,
    historyEntries,
    scannedAtIso,
  };
}

export function buildEmoneySyncPreview(params: {
  readonly scan: DecodedEmoneyScanResult;
  readonly previousBalanceMinor: number;
  readonly existingDedupeHashes: ReadonlySet<string>;
}): EmoneySyncPreview {
  const unseenHistory = params.scan.historyEntries.filter(
    (entry) => !params.existingDedupeHashes.has(entry.dedupeHash),
  );

  if (unseenHistory.length > 0) {
    return {
      issuer: params.scan.issuer,
      cardUidHash: params.scan.cardUidHash,
      cardLast4: params.scan.cardLast4,
      previousBalanceMinor: params.previousBalanceMinor,
      currentBalanceMinor: params.scan.balanceMinor,
      transactionsToRecord: unseenHistory.map((item) => ({
        type: item.type,
        amountMinor: item.amountMinor,
        adjustmentDirection: null,
        merchantName: item.merchantLabel,
        note: `NFC chip scan (${params.scan.issuer})`,
        occurredAtIso: item.occurredAtIso,
        dedupeHash: item.dedupeHash,
      })),
      usedBalanceDeltaFallback: false,
    };
  }

  const deltaMinor = params.scan.balanceMinor - params.previousBalanceMinor;
  if (deltaMinor === 0) {
    return {
      issuer: params.scan.issuer,
      cardUidHash: params.scan.cardUidHash,
      cardLast4: params.scan.cardLast4,
      previousBalanceMinor: params.previousBalanceMinor,
      currentBalanceMinor: params.scan.balanceMinor,
      transactionsToRecord: [],
      usedBalanceDeltaFallback: false,
    };
  }

  const absDelta = Math.abs(deltaMinor);
  const dedupeHash = hashNormalizedSignature(
    `delta:${params.scan.cardUidHash}:${params.previousBalanceMinor}:${params.scan.balanceMinor}`,
  );
  if (params.existingDedupeHashes.has(dedupeHash)) {
    return {
      issuer: params.scan.issuer,
      cardUidHash: params.scan.cardUidHash,
      cardLast4: params.scan.cardLast4,
      previousBalanceMinor: params.previousBalanceMinor,
      currentBalanceMinor: params.scan.balanceMinor,
      transactionsToRecord: [],
      usedBalanceDeltaFallback: true,
    };
  }

  return {
    issuer: params.scan.issuer,
    cardUidHash: params.scan.cardUidHash,
    cardLast4: params.scan.cardLast4,
    previousBalanceMinor: params.previousBalanceMinor,
    currentBalanceMinor: params.scan.balanceMinor,
    transactionsToRecord: [
      {
        type: deltaMinor < 0 ? 'expense' : 'income',
        amountMinor: absDelta,
        adjustmentDirection: null,
        merchantName: deltaMinor < 0 ? 'E-Money Card Tap' : 'E-Money Top-Up',
        note: `NFC balance delta (${params.scan.issuer})`,
        occurredAtIso: params.scan.scannedAtIso,
        dedupeHash,
      },
    ],
    usedBalanceDeltaFallback: true,
  };
}

export function getEmoneyIssuerLabel(issuer: EmoneyIssuer): string {
  switch (issuer) {
    case 'mandiri_emoney':
      return 'Mandiri e-money';
    case 'bca_flazz':
      return 'BCA Flazz';
    case 'bni_tapcash':
      return 'BNI TapCash';
    case 'bri_brizzi':
      return 'BRI BRIZZI';
    case 'jakcard':
      return 'JakCard';
    case 'megacash':
      return 'MegaCash';
    case 'kmt_commuter':
      return 'KMT Commuter';
    default:
      return 'E-Money Card';
  }
}
