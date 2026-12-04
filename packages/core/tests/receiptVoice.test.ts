import { describe, expect, it } from 'vitest';
import {
  parseLocalReceiptOrTransferText,
  parseVoiceTranscript,
  recomputeWalletBalance,
} from '../src';

describe('@kirafin/core local receipt and voice parsers', () => {
  it('parses Indonesian minimarket receipt grand total while ignoring subtotal, discount, PPN, and change', () => {
    const receiptText = [
      'ALFAMART KEMANG SELATAN',
      'TEH BOTOL 2x 8.000',
      'ROTI TAWAR 15.000',
      'SUBTOTAL : Rp 23.000',
      'DISKON : Rp 2.000',
      'PPN 11% : Rp 2.310',
      'GRAND TOTAL : Rp 21.000',
      'TUNAI : Rp 50.000',
      'KEMBALIAN : Rp 29.000',
      '03-12-2026 12:15',
    ].join('\n');

    const parsed = parseLocalReceiptOrTransferText(receiptText);
    expect(parsed).not.toBeNull();
    expect(parsed?.kind).toBe('receipt');
    expect(parsed?.txType).toBe('expense');
    expect(parsed?.merchantName).toBe('ALFAMART KEMANG SELATAN');
    expect(parsed?.totalMinor).toBe(21_000);
    expect(parsed?.adminFeeMinor).toBe(0);
    expect(parsed?.occurredDate).toBe('03-12-2026');
  });

  it('parses BI-FAST transfer proof with separate admin fee and generates stable dedupeHash', () => {
    const transferText = [
      'Transfer Berhasil BI-FAST',
      'Penerima : ANDI WIJAYA',
      'Nominal : Rp 500.000',
      'Biaya Admin : Rp 2.500',
      'Total Transaksi : Rp 502.500',
      'No. Ref : BFAST20261203001',
    ].join('\n');

    const parsed = parseLocalReceiptOrTransferText(transferText);
    const secondRun = parseLocalReceiptOrTransferText(transferText);

    expect(parsed?.kind).toBe('transfer_proof');
    expect(parsed?.txType).toBe('transfer');
    expect(parsed?.totalMinor).toBe(502_500);
    expect(parsed?.adminFeeMinor).toBe(2_500);
    expect(parsed?.referenceCode).toBe('BFAST20261203001');
    expect(parsed?.dedupeHash).toBe(secondRun?.dedupeHash);
  });

  it('debits the parsed total once because the admin fee is already included', () => {
    const transferText = [
      'Transfer Berhasil BI-FAST',
      'Penerima : ANDI WIJAYA',
      'Nominal : Rp 500.000',
      'Biaya Admin : Rp 2.500',
      'Total Transaksi : Rp 502.500',
    ].join('\n');
    const parsed = parseLocalReceiptOrTransferText(transferText);
    if (!parsed) throw new Error('expected a parsed transfer proof');

    expect(parsed.totalMinor).toBe(502_500);
    expect(parsed.adminFeeMinor).toBe(2_500);

    const balance = recomputeWalletBalance({
      walletId: 'bank-1',
      openingBalanceMinor: 1_000_000,
      transactions: [
        {
          id: 'tx-1',
          walletId: 'bank-1',
          counterpartyWalletId: 'destination-1',
          type: 'transfer',
          amountMinor: parsed.totalMinor,
          // Callers must not add the parsed fee again.
          feeMinor: 0,
        },
      ],
    });
    expect(balance).toBe(497_500);
  });

  it('parses Indonesian slang and English voice transcripts', () => {
    expect(parseVoiceTranscript('makan siang 45rb')).toMatchObject({
      txType: 'expense',
      amountMinor: 45_000,
      currencyCode: 'IDR',
      note: 'makan siang',
    });

    expect(parseVoiceTranscript('beli kopi 28k pakai GoPay')).toMatchObject({
      txType: 'expense',
      amountMinor: 28_000,
      currencyCode: 'IDR',
      walletHint: 'gopay',
    });

    expect(parseVoiceTranscript('gaji 8,5jt masuk Mandiri')).toMatchObject({
      txType: 'income',
      amountMinor: 8_500_000,
      currencyCode: 'IDR',
      walletHint: 'mandiri',
    });

    expect(parseVoiceTranscript('parkir goceng tunai')).toMatchObject({
      txType: 'expense',
      amountMinor: 5_000,
      currencyCode: 'IDR',
      walletHint: 'tunai',
      note: 'parkir',
    });

    expect(parseVoiceTranscript('lunch 12.50 cash')).toMatchObject({
      txType: 'expense',
      amountMinor: 1_250,
      currencyCode: 'USD',
      walletHint: 'cash',
      note: 'lunch',
    });
  });

  it('detects transfer intent and keeps the wallet hint for top-ups', () => {
    expect(parseVoiceTranscript('top up saldo 100rb ke Dana')).toMatchObject({
      txType: 'transfer',
      amountMinor: 100_000,
      currencyCode: 'IDR',
      walletHint: 'dana',
    });
    expect(parseVoiceTranscript('transfer ke BCA 250.000')).toMatchObject({
      txType: 'transfer',
      amountMinor: 250_000,
      walletHint: 'bca',
    });
  });
});
