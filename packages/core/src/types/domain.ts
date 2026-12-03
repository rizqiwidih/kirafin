import { z } from 'zod';

export const WorkspaceTypeSchema = z.enum(['personal', 'couple', 'family']);
export type WorkspaceType = z.infer<typeof WorkspaceTypeSchema>;

export const MemberRoleSchema = z.enum(['admin', 'co_admin', 'child', 'viewer']);
export type MemberRole = z.infer<typeof MemberRoleSchema>;

export const TonePersonaSchema = z.enum([
  'silly',
  'professional',
  'formal_brief',
  'casual_friendly',
  'toxic',
]);
export type TonePersona = z.infer<typeof TonePersonaSchema>;

export const LocaleSchema = z.enum(['id', 'en']);
export type Locale = z.infer<typeof LocaleSchema>;

export const LocaleModeSchema = z.enum(['system', 'id', 'en']);
export type LocaleMode = z.infer<typeof LocaleModeSchema>;

export const ThemeModeSchema = z.enum(['system', 'dark', 'light']);
export type ThemeMode = z.infer<typeof ThemeModeSchema>;

export const WalletTypeSchema = z.enum([
  'cash',
  'bank',
  'e_wallet',
  'credit_card',
  'paylater',
  'e_money',
  'investment',
]);
export type WalletType = z.infer<typeof WalletTypeSchema>;

export const WalletTextColorModeSchema = z.enum(['auto', 'light', 'dark']);
export type WalletTextColorMode = z.infer<typeof WalletTextColorModeSchema>;

export const EmoneyIssuerSchema = z.enum([
  'mandiri_emoney',
  'bca_flazz',
  'bni_tapcash',
  'bri_brizzi',
  'jakcard',
  'megacash',
  'kmt_commuter',
  'other',
]);
export type EmoneyIssuer = z.infer<typeof EmoneyIssuerSchema>;

export const TxTypeSchema = z.enum(['expense', 'income', 'transfer', 'adjustment']);
export type TxType = z.infer<typeof TxTypeSchema>;

export const BudgetBucketSchema = z.enum(['needs', 'wants', 'savings', 'none']);
export type BudgetBucket = z.infer<typeof BudgetBucketSchema>;

export const TxSourceSchema = z.enum([
  'manual',
  'notification_auto',
  'notification_draft',
  'voice_local',
  'voice_ai',
  'receipt_ocr',
  'receipt_ai',
  'import_csv',
  'import_xlsx',
  'import_pdf',
  'share_intent',
  'nfc_emoney',
  'recurring',
  'reconcile',
]);
export type TxSource = z.infer<typeof TxSourceSchema>;

export const AssetClassSchema = z.enum([
  'gold',
  'silver',
  'stock',
  'etf',
  'mutual_fund',
  'bond',
  'crypto',
  'forex',
]);
export type AssetClass = z.infer<typeof AssetClassSchema>;

// Minor-unit decimal exponents per ISO 4217 currency code.
export const CURRENCY_EXPONENTS: Record<string, number> = {
  IDR: 0,
  JPY: 0,
  KRW: 0,
  USD: 2,
  SGD: 2,
  EUR: 2,
  MYR: 2,
  GBP: 2,
  AUD: 2,
};

export const DEFAULT_CURRENCY_CODE = 'IDR';
export const DEFAULT_PAYDAY_DAY = 1;
export const DEFAULT_TIMEZONE = 'Asia/Jakarta';
export const DEFAULT_BALANCE_MASK = '••••••';

export function getCurrencyExponent(currencyCode: string): number {
  const normalized = currencyCode.trim().toUpperCase();
  return CURRENCY_EXPONENTS[normalized] ?? 2;
}
