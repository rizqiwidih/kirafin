import { describe, expect, it } from 'vitest';
import { buildEmoneySyncPreview, classifyNfcError, decodeIndonesianEmoneyScan } from '../src';

describe('Indonesian NFC e-money APDU & FeliCa decoders', () => {
  it('decodes Mandiri e-money LE balance, masked last4 PAN, and chip history with deduplication', () => {
    const scan = decodeIndonesianEmoneyScan({
      uidHex: '04A1B2C3D4E5F6',
      tech: 'isodep',
      issuerHint: 'mandiri_emoney',
      panHex: '6032980012344321',
      balanceResponseHex: 'F82401009000',
      historyResponsesHex: ['00983A0000F82401000000000A9000'],
      scannedAtIso: '2026-12-03T07:00:00.000Z',
    });

    expect(scan.issuer).toBe('mandiri_emoney');
    expect(scan.cardLast4).toBe('4321');
    expect(scan.balanceMinor).toBe(75_000);
    expect(scan.historySupported).toBe(true);
    expect(scan.historyEntries).toHaveLength(1);
    expect(scan.historyEntries[0]?.amountMinor).toBe(15_000);
    expect(scan.historyEntries[0]?.type).toBe('expense');

    const firstPreview = buildEmoneySyncPreview({
      scan,
      previousBalanceMinor: 90_000,
      existingDedupeHashes: new Set(),
    });
    expect(firstPreview.usedBalanceDeltaFallback).toBe(false);
    expect(firstPreview.transactionsToRecord).toHaveLength(1);

    const existingHash = firstPreview.transactionsToRecord[0]?.dedupeHash ?? '';
    const secondPreview = buildEmoneySyncPreview({
      scan,
      previousBalanceMinor: 75_000,
      existingDedupeHashes: new Set([existingHash]),
    });
    expect(secondPreview.transactionsToRecord).toHaveLength(0);
  });

  it('decodes BCA Flazz Gen 1 BE, Gen 2 LE, and falls back to balance-delta transaction', () => {
    const gen1 = decodeIndonesianEmoneyScan({
      uidHex: '0411223344',
      tech: 'isodep',
      issuerHint: 'bca_flazz',
      balanceResponseHex: '0000C3509000',
      historyResponsesHex: [],
      scannedAtIso: '2026-12-03T07:30:00.000Z',
    });

    expect(gen1.balanceMinor).toBe(50_000);
    expect(gen1.historySupported).toBe(false);
    expect(gen1.cardLast4).toBe('3344');

    const gen2 = decodeIndonesianEmoneyScan({
      uidHex: '0411223344',
      tech: 'isodep',
      issuerHint: 'bca_flazz',
      balanceResponseHex: '50C300009100',
    });
    expect(gen2.balanceMinor).toBe(50_000);

    const preview = buildEmoneySyncPreview({
      scan: gen1,
      previousBalanceMinor: 67_500,
      existingDedupeHashes: new Set(),
    });
    expect(preview.usedBalanceDeltaFallback).toBe(true);
    expect(preview.transactionsToRecord).toHaveLength(1);
    expect(preview.transactionsToRecord[0]?.type).toBe('expense');
    expect(preview.transactionsToRecord[0]?.amountMinor).toBe(17_500);
  });

  it('decodes BNI TapCash (direct + CEPAS), BRI BRIZZI, JakCard, MegaCash, and KMT Commuter FeliCa fixtures', () => {
    expect(
      decodeIndonesianEmoneyScan({
        uidHex: '04556677',
        tech: 'isodep',
        issuerHint: 'bni_tapcash',
        balanceResponseHex: '00009C409000',
      }).balanceMinor,
    ).toBe(40_000);

    // CEPAS 16-byte purse header: balance 45,000 = 0x00AFC8 at bytes [2..4]
    expect(
      decodeIndonesianEmoneyScan({
        uidHex: '04556677',
        tech: 'isodep',
        issuerHint: 'bni_tapcash',
        balanceResponseHex: '020000AFC800000000000000000000009000',
      }).balanceMinor,
    ).toBe(45_000);

    expect(
      decodeIndonesianEmoneyScan({
        uidHex: '04AABBCC',
        tech: 'isodep',
        issuerHint: 'bri_brizzi',
        balanceResponseHex: 'A86100009100',
      }).balanceMinor,
    ).toBe(25_000);

    expect(
      decodeIndonesianEmoneyScan({
        uidHex: '04DDEEFF',
        tech: 'isodep',
        issuerHint: 'jakcard',
        balanceResponseHex: '00002EE09000',
      }).balanceMinor,
    ).toBe(12_000);

    expect(
      decodeIndonesianEmoneyScan({
        uidHex: '04998877',
        tech: 'isodep',
        issuerHint: 'megacash',
        balanceResponseHex: '307500009000',
      }).balanceMinor,
    ).toBe(30_000);

    const kmt = decodeIndonesianEmoneyScan({
      uidHex: '012E456789ABCDEF',
      tech: 'felica',
      issuerHint: 'kmt_commuter',
      balanceResponseHex: '0000000000000000DC82000000000000',
    });
    expect(kmt.issuer).toBe('kmt_commuter');
    expect(kmt.balanceMinor).toBe(33_500);
  });

  it('guards malformed or short payloads and classifies native NFC error codes cleanly', () => {
    expect(
      decodeIndonesianEmoneyScan({
        uidHex: '04AA',
        tech: 'isodep',
        issuerHint: 'mandiri_emoney',
        balanceResponseHex: '6A82',
      }).balanceMinor,
    ).toBe(0);

    expect(classifyNfcError(new Error('ERR_TAG_LOST: Tag was lost'))).toBe('ERR_TAG_LOST');
    expect(
      classifyNfcError(new Error('ERR_FLAZZ_GEN1_ENCRYPTED: Legacy BCA Flazz Gen 1 detected')),
    ).toBe('ERR_FLAZZ_GEN1_ENCRYPTED');
    expect(classifyNfcError(new Error('ERR_UNSUPPORTED_CARD: Unsupported card'))).toBe(
      'ERR_UNSUPPORTED_CARD',
    );
    expect(classifyNfcError(new Error('ERR_NFC_DISABLED: NFC is disabled'))).toBe(
      'ERR_NFC_DISABLED',
    );
    expect(classifyNfcError(new Error('ERR_NFC_UNSUPPORTED: No NFC hardware'))).toBe(
      'ERR_NFC_UNSUPPORTED',
    );
    expect(classifyNfcError(new Error('Unknown transceive timeout'))).toBe('ERR_NFC_READ');
  });

  it('decodes rich parsedHistoryItems with timestamps and terminal labels for BCA Flazz Gen 2', () => {
    const scan = decodeIndonesianEmoneyScan({
      uidHex: '04AA1122334455',
      tech: 'isodep',
      issuerHint: 'bca_flazz',
      panHex: '6013500112342657',
      balanceResponseHex: '000009C49000',
      parsedHistoryItems: [
        {
          type: 'expense',
          amountMinor: 15_000,
          balanceAfterMinor: 2_500,
          occurredAtIso: '2026-12-04T06:45:00.000Z',
          terminalId: 'TRANSJAKARTA',
        },
        {
          type: 'income',
          amountMinor: 17_500,
          balanceAfterMinor: 17_500,
          occurredAtIso: '2026-12-03T18:10:00.000Z',
          terminalId: 'BCA ATM',
        },
      ],
    });

    expect(scan.cardLast4).toBe('2657');
    expect(scan.balanceMinor).toBe(2_500);
    expect(scan.historySupported).toBe(true);
    expect(scan.historyEntries).toHaveLength(2);
    expect(scan.historyEntries[0]?.merchantLabel).toBe('Tap · TRANSJAKARTA');
    expect(scan.historyEntries[0]?.occurredAtIso).toBe('2026-12-04T06:45:00.000Z');
    expect(scan.historyEntries[1]?.merchantLabel).toBe('Top-Up · BCA ATM');
  });
});
