import type { BudgetBucket, Locale } from '../types/domain';

export interface DefaultCategoryTemplate {
  readonly key: string;
  readonly txKind: 'expense' | 'income';
  readonly budgetBucket: BudgetBucket;
  readonly iconKey: string;
  readonly colorToken: string;
  readonly sortOrder: number;
  readonly names: Record<Locale, string>;
}

export const DEFAULT_SYSTEM_CATEGORIES: readonly DefaultCategoryTemplate[] = [
  // Needs (50%)
  {
    key: 'groceries',
    txKind: 'expense',
    budgetBucket: 'needs',
    iconKey: 'shopping-cart',
    colorToken: 'emerald',
    sortOrder: 10,
    names: { id: 'Belanja Bulanan', en: 'Groceries' },
  },
  {
    key: 'food_daily',
    txKind: 'expense',
    budgetBucket: 'needs',
    iconKey: 'fork-knife',
    colorToken: 'emerald',
    sortOrder: 20,
    names: { id: 'Makan & Minum', en: 'Food & Drink' },
  },
  {
    key: 'transport',
    txKind: 'expense',
    budgetBucket: 'needs',
    iconKey: 'car',
    colorToken: 'emerald',
    sortOrder: 30,
    names: { id: 'Transportasi', en: 'Transport' },
  },
  {
    key: 'utilities',
    txKind: 'expense',
    budgetBucket: 'needs',
    iconKey: 'house',
    colorToken: 'emerald',
    sortOrder: 40,
    names: { id: 'Tagihan & Utilitas', en: 'Bills & Utilities' },
  },
  {
    key: 'health',
    txKind: 'expense',
    budgetBucket: 'needs',
    iconKey: 'first-aid',
    colorToken: 'emerald',
    sortOrder: 50,
    names: { id: 'Kesehatan', en: 'Healthcare' },
  },
  // Wants (30%)
  {
    key: 'coffee_snacks',
    txKind: 'expense',
    budgetBucket: 'wants',
    iconKey: 'coffee',
    colorToken: 'amber',
    sortOrder: 60,
    names: { id: 'Kopi & Jajan', en: 'Coffee & Snacks' },
  },
  {
    key: 'entertainment',
    txKind: 'expense',
    budgetBucket: 'wants',
    iconKey: 'film-strip',
    colorToken: 'amber',
    sortOrder: 70,
    names: { id: 'Hiburan', en: 'Entertainment' },
  },
  {
    key: 'shopping',
    txKind: 'expense',
    budgetBucket: 'wants',
    iconKey: 'bag',
    colorToken: 'amber',
    sortOrder: 80,
    names: { id: 'Belanja Pribadi', en: 'Shopping' },
  },
  // Savings (20%)
  {
    key: 'savings_goal',
    txKind: 'expense',
    budgetBucket: 'savings',
    iconKey: 'piggy-bank',
    colorToken: 'emerald',
    sortOrder: 90,
    names: { id: 'Tabungan & Investasi', en: 'Savings & Investments' },
  },
  {
    key: 'debt_repayment',
    txKind: 'expense',
    budgetBucket: 'savings',
    iconKey: 'receipt',
    colorToken: 'emerald',
    sortOrder: 100,
    names: { id: 'Cicilan & Utang', en: 'Debt Repayment' },
  },
  // Income
  {
    key: 'salary',
    txKind: 'income',
    budgetBucket: 'none',
    iconKey: 'briefcase',
    colorToken: 'emerald',
    sortOrder: 110,
    names: { id: 'Gaji', en: 'Salary' },
  },
  {
    key: 'freelance',
    txKind: 'income',
    budgetBucket: 'none',
    iconKey: 'laptop',
    colorToken: 'emerald',
    sortOrder: 120,
    names: { id: 'Freelance & Bonus', en: 'Freelance & Bonus' },
  },
  {
    key: 'other_income',
    txKind: 'income',
    budgetBucket: 'none',
    iconKey: 'coins',
    colorToken: 'emerald',
    sortOrder: 130,
    names: { id: 'Pemasukan Lainnya', en: 'Other Income' },
  },
];

export function buildDefaultCategorySeeds(params: {
  workspaceId: string;
  locale: Locale;
  nowIso: string;
  generateId: () => string;
}) {
  return DEFAULT_SYSTEM_CATEGORIES.map((template) => ({
    id: params.generateId(),
    workspaceId: params.workspaceId,
    name: template.names[params.locale],
    txKind: template.txKind,
    budgetBucket: template.budgetBucket,
    iconKey: template.iconKey,
    colorToken: template.colorToken,
    isSystem: true,
    sortOrder: template.sortOrder,
    updatedAt: params.nowIso,
    deletedAt: null,
    version: 1,
    updatedByDeviceId: 'seed',
  }));
}

export function translateCategoryLabel(name: string, locale: Locale): string {
  const trimmed = name.trim();
  const normalized = trimmed.toLowerCase();
  for (const template of DEFAULT_SYSTEM_CATEGORIES) {
    if (
      template.names.id.toLowerCase() === normalized ||
      template.names.en.toLowerCase() === normalized
    ) {
      return template.names[locale];
    }
  }
  return trimmed;
}
