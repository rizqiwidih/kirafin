import { describe, expect, it } from 'vitest';
import {
  BUILTIN_INDONESIAN_NOTIFICATION_RULES,
  type NotificationRuleSpec,
  parseAndroidNotification,
} from '../src';

describe('@kirafin/core Android bank notification parser', () => {
  it.each([
    {
      provider: 'BCA',
      packageName: 'com.bca',
      title: 'myBCA',
      body: 'Pembayaran QRIS berhasil sebesar Rp 45.000 di KOPI KENANGAN',
      expectedType: 'expense',
      expectedAmount: 45_000,
    },
    {
      provider: 'Mandiri',
      packageName: 'id.bmri.livin',
      title: "Livin' by Mandiri",
      body: 'Transfer berhasil Rp1.250.000,00 ke BUDI SANTOSO via BI-FAST',
      expectedType: 'expense',
      expectedAmount: 1_250_000,
    },
    {
      provider: 'BRI',
      packageName: 'id.co.bri.brimo',
      title: 'BRImo',
      body: 'Transaksi QRIS di INDOMARET sebesar Rp78.500,- berhasil',
      expectedType: 'expense',
      expectedAmount: 78_500,
    },
    {
      provider: 'BNI',
      packageName: 'src.com.bni',
      title: 'BNI Mobile Banking',
      body: 'Dana masuk sebesar Rp 8.500.000 dari PT MAJU BERSAMA',
      expectedType: 'income',
      expectedAmount: 8_500_000,
    },
    {
      provider: 'BSI',
      packageName: 'com.bsm.activity2',
      title: 'BSI Mobile',
      body: 'Pembayaran QRIS berhasil Rp 35.000 di WARUNG SEHAT',
      expectedType: 'expense',
      expectedAmount: 35_000,
    },
    {
      provider: 'Jago',
      packageName: 'com.jago.digitalBanking',
      title: 'Jago',
      body: 'Uang masuk Rp250.000 dari SINTA PRATIWI',
      expectedType: 'income',
      expectedAmount: 250_000,
    },
    {
      provider: 'SeaBank',
      packageName: 'id.co.bankbkemobile.digitalbank',
      title: 'SeaBank',
      body: 'Transfer keluar Rp 150.000 ke RINA',
      expectedType: 'expense',
      expectedAmount: 150_000,
    },
    {
      provider: 'Blu',
      packageName: 'com.bcadigital.blu',
      title: 'blu by BCA Digital',
      body: 'Transaksi blu QRIS Rp 24.000 di FAMILYMART',
      expectedType: 'expense',
      expectedAmount: 24_000,
    },
    {
      provider: 'GoPay',
      packageName: 'com.gojek.app',
      title: 'GoPay',
      body: 'Pembayaran GoPay Rp 28.000 di FORECAFÉ berhasil',
      expectedType: 'expense',
      expectedAmount: 28_000,
    },
    {
      provider: 'OVO',
      packageName: 'ovo.id',
      title: 'OVO',
      body: 'Berhasil membayar IDR 52.000 di GRAB FOOD',
      expectedType: 'expense',
      expectedAmount: 52_000,
    },
    {
      provider: 'DANA',
      packageName: 'id.dana',
      title: 'DANA',
      body: 'Bayar di ALFAMART senilai Rp 31.500 berhasil',
      expectedType: 'expense',
      expectedAmount: 31_500,
    },
    {
      provider: 'ShopeePay',
      packageName: 'com.shopee.id',
      title: 'ShopeePay',
      body: 'Pembayaran ShopeePay Rp 95.000 ke MERCHANT SHOPEE berhasil',
      expectedType: 'expense',
      expectedAmount: 95_000,
    },
    {
      provider: 'ShopeePay',
      packageName: 'com.shopee.id.pay',
      title: 'ShopeePay',
      body: 'Transfer ke SeaBank Widi sebesar Rp250.000 berhasil',
      expectedType: 'expense',
      expectedAmount: 250_000,
    },
    {
      provider: 'SeaBank',
      packageName: 'id.co.bankbkemobile.digitalbank',
      title: 'SeaBank',
      body: 'Transfer masuk Rp250.000 dari ShopeePay ke rekening Anda berhasil',
      expectedType: 'income',
      expectedAmount: 250_000,
    },
    {
      provider: 'LinkAja',
      packageName: 'com.telkom.mwallet',
      title: 'LinkAja',
      body: 'Pembayaran LinkAja Rp 18.000 di COMMUTER LINE berhasil',
      expectedType: 'expense',
      expectedAmount: 18_000,
    },
  ])(
    'parses real notification fixture for $provider ($packageName)',
    ({ provider, packageName, title, body, expectedType, expectedAmount }) => {
      const parsed = parseAndroidNotification(
        {
          packageName,
          title,
          body,
          receivedAtIso: '2026-12-03T06:30:00.000Z',
        },
        BUILTIN_INDONESIAN_NOTIFICATION_RULES,
      );

      expect(parsed).not.toBeNull();
      expect(parsed?.providerName).toBe(provider);
      expect(parsed?.txType).toBe(expectedType);
      expect(parsed?.amountMinor).toBe(expectedAmount);
      expect(parsed?.dedupeHash).toMatch(/^notif_[0-9a-f]{16}$/);
    },
  );

  it('ignores promo spam and OTP messages from enabled bank packages', () => {
    const promo = parseAndroidNotification({
      packageName: 'com.gojek.app',
      title: 'Promo Akhir Tahun!',
      body: 'Diskon hingga Rp 50.000 pakai GoPay voucher spesial hari ini!',
      receivedAtIso: '2026-12-03T06:30:00.000Z',
    });
    expect(promo).toBeNull();

    const otp = parseAndroidNotification({
      packageName: 'com.bca',
      title: 'Kode OTP BCA',
      body: 'Jangan berikan kode OTP transaksi Rp 500.000 kepada siapapun.',
      receivedAtIso: '2026-12-03T06:30:00.000Z',
    });
    expect(otp).toBeNull();
  });

  it('prioritizes custom user rules and guards against unsafe ReDoS regexes', () => {
    const rules: NotificationRuleSpec[] = [
      {
        id: 'unsafe-custom',
        packageName: 'com.custom.bank',
        providerName: 'BrokenRegexBank',
        txType: 'expense',
        amountRegex: '(a+)+$',
        includeKeywords: ['bayar'],
        excludeKeywords: [],
        isBuiltin: false,
        isEnabled: true,
      },
      {
        id: 'safe-custom',
        packageName: 'com.custom.bank',
        providerName: 'Bank Daerah',
        defaultWalletId: 'wallet-daerah-1',
        txType: 'expense',
        amountRegex: 'Nominal:\\s*Rp\\s*([0-9.]+)',
        merchantRegex: 'Merchant:\\s*([A-Za-z0-9 ]+)',
        includeKeywords: ['bayar'],
        excludeKeywords: [],
        isBuiltin: false,
        isEnabled: true,
      },
    ];

    const parsed = parseAndroidNotification(
      {
        packageName: 'com.custom.bank',
        title: 'Notif Bayar',
        body: 'Merchant: WARUNG KOPI Nominal: Rp 27.500 sukses',
        receivedAtIso: '2026-12-03T06:30:00.000Z',
      },
      rules,
    );

    expect(parsed?.ruleId).toBe('safe-custom');
    expect(parsed?.amountMinor).toBe(27_500);
    expect(parsed?.merchantName).toBe('WARUNG KOPI');
    expect(parsed?.matchedWalletId).toBe('wallet-daerah-1');
  });

  it('produces identical dedupe hashes for duplicate notifications in the same minute', () => {
    const a = parseAndroidNotification({
      packageName: 'com.bca',
      title: 'myBCA',
      body: 'Pembayaran QRIS berhasil sebesar Rp 19.000 di TOKO BUKU',
      receivedAtIso: '2026-12-03T06:30:05.000Z',
    });
    const b = parseAndroidNotification({
      packageName: 'com.bca',
      title: 'myBCA',
      body: 'Pembayaran QRIS berhasil sebesar Rp 19.000 di TOKO BUKU',
      receivedAtIso: '2026-12-03T06:30:49.000Z',
    });

    expect(a?.dedupeHash).toBe(b?.dedupeHash);
  });
});
