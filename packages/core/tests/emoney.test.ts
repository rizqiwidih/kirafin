import { describe, expect, it } from 'vitest';
import { buildEmoneySyncPreview, decodeIndonesianEmoneyScan } from '../src';

describe('Indonesian NFC e-money APDU & FeliCa decoders', () => {
  it('decodes Mandiri e-money LE balance, masked last4 PAN, and chip history with deduplication', () => {
    // 75,000 IDR = 0x000124F8 -> LE bytes: F8 24 01 00 + SW1/SW2 90 00
    const scan = decodeIndonesianEmoneyScan({
      uidHex: '04A1B2C3D4E5F6',
      tech: 'isodep',
      issuerHint: 'mandiri_emoney',
      panHex: '6032980012344321',
      balanceResponseHex: 'F82401009000',
      // 1 expense row: op 0x00 (expense), 15,000 LE (98 3A 00 00), balanceAfter 75,000 LE (F8 24 01 00), seq 0000000A + 9000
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

  it('decodes BCA Flazz BE balance and falls back to balance-delta transaction when history is locked', () => {
    // 50,000 IDR = 0x0000C350 -> 4-byte BE + 9000
    const scan = decodeIndonesianEmoneyScan({
      uidHex: '0411223344',
      tech: 'isodep',
      issuerHint: 'bca_flazz',
      balanceResponseHex: '0000C3509000',
      historyResponsesHex: [],
      scannedAtIso: '2026-12-03T07:30:00.000Z',
    });

    expect(scan.balanceMinor).toBe(50_000);
    expect(scan.historySupported).toBe(false);
    expect(scan.cardLast4).toBe('3344');

    const preview = buildEmoneySyncPreview({
      scan,
      previousBalanceMinor: 67_500,
      existingDedupeHashes: new Set(),
    });
    expect(preview.usedBalanceDeltaFallback).toBe(true);
    expect(preview.transactionsToRecord).toHaveLength(1);
    expect(preview.transactionsToRecord[0]?.type).toBe('expense');
    expect(preview.transactionsToRecord[0]?.amountMinor).toBe(17_500);
  });

  it('decodes BNI TapCash, BRI BRIZZI, JakCard, MegaCash, and KMT Commuter FeliCa fixtures', () => {
    // BNI TapCash (BE 40,000 = 0x00009C40)
    expect(
      decodeIndonesianEmoneyScan({
        uidHex: '04556677',
        tech: 'isodep',
        issuerHint: 'bni_tapcash',
        balanceResponseHex: '00009C409000',
      }).balanceMinor,
    ).toBe(40_000);

    // BRI BRIZZI (LE 25,000 = 0x000061A8 -> A8 61 00 00)
    expect(
      decodeIndonesianEmoneyScan({
        uidHex: '04AABBCC',
        tech: 'isodep',
        issuerHint: 'bri_brizzi',
        balanceResponseHex: 'A86100009000',
      }).balanceMinor,
    ).toBe(25_000);

    // JakCard (BE 12,000 = 0x00002EE0)
    expect(
      decodeIndonesianEmoneyScan({
        uidHex: '04DDEEFF',
        tech: 'isodep',
        issuerHint: 'jakcard',
        balanceResponseHex: '00002EE09000',
      }).balanceMinor,
    ).toBe(12_000);

    // MegaCash (LE 30,000 = 0x00007530 -> 30 75 00 00)
    expect(
      decodeIndonesianEmoneyScan({
        uidHex: '04998877',
        tech: 'isodep',
        issuerHint: 'megacash',
        balanceResponseHex: '307500009000',
      }).balanceMinor,
    ).toBe(30_000);

    // KMT Commuter FeliCa (Block 0 bytes [8..11] = LE 33,500 = 0x000082DC -> DC 82 00 00)
    const kmt = decodeIndonesianEmoneyScan({
      uidHex: '012E456789ABCDEF',
      tech: 'felica',
      issuerHint: 'kmt_commuter',
      balanceResponseHex: '0000000000000000DC82000000000000',
    });
    expect(kmt.issuer).toBe('kmt_commuter');
    expect(kmt.balanceMinor).toBe(33_500);
  });
});
