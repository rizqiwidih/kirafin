import { z } from 'zod';
import {
  BudgetBucketSchema,
  EmoneyIssuerSchema,
  TxSourceSchema,
  TxTypeSchema,
  WalletTextColorModeSchema,
  WalletTypeSchema,
  WorkspaceTypeSchema,
} from '../types/domain';

const IsoDateTimeSchema = z.string().datetime({ offset: true });
const CurrencyCodeSchema = z
  .string()
  .trim()
  .length(3)
  .transform((v) => v.toUpperCase());
const SafePositiveMinorSchema = z.number().int().positive().refine(Number.isSafeInteger);
const SafeNonNegativeMinorSchema = z.number().int().min(0).refine(Number.isSafeInteger);
const SafeMinorSchema = z.number().int().refine(Number.isSafeInteger);

export const SyncMetadataSchema = z.object({
  updatedAt: IsoDateTimeSchema,
  deletedAt: IsoDateTimeSchema.nullable().default(null),
  version: z.number().int().min(1).default(1),
  updatedByDeviceId: z.string().min(1).default('local'),
});

export const WorkspaceEntitySchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
  type: WorkspaceTypeSchema.default('personal'),
  baseCurrency: CurrencyCodeSchema.default('IDR'),
  paydayDay: z.number().int().min(1).max(31).default(1),
  paydayWeekendShift: z.enum(['none', 'previous_friday', 'next_monday']).default('none'),
  budgetNeedsPct: z.number().int().min(0).max(100).default(50),
  budgetWantsPct: z.number().int().min(0).max(100).default(30),
  budgetSavingsPct: z.number().int().min(0).max(100).default(20),
  emergencyFundMonths: z
    .union([z.literal(3), z.literal(6), z.literal(9), z.literal(12)])
    .default(6),
  createdBy: z.string().min(1),
  createdAt: IsoDateTimeSchema,
}).refine(
  (ws) => ws.budgetNeedsPct + ws.budgetWantsPct + ws.budgetSavingsPct === 100,
  '50/30/20 allocation percentages must sum to 100',
);
export type WorkspaceEntity = z.infer<typeof WorkspaceEntitySchema>;

export const WalletGroupEntitySchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1).max(60),
  iconKey: z.string().min(1).default('folder'),
  sortOrder: z.number().int().default(0),
  createdAt: IsoDateTimeSchema,
});
export type WalletGroupEntity = z.infer<typeof WalletGroupEntitySchema>;

export const WalletEntitySchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  walletGroupId: z.string().uuid().nullable().default(null),
  name: z.string().trim().min(1).max(60),
  type: WalletTypeSchema,
  currencyCode: CurrencyCodeSchema.default('IDR'),
  openingBalanceMinor: SafeMinorSchema.default(0),
  cachedBalanceMinor: SafeMinorSchema.default(0),
  includeInTotalBalance: z.boolean().default(true),
  creditLimitMinor: SafePositiveMinorSchema.nullable().default(null),
  statementDay: z.number().int().min(1).max(31).nullable().default(null),
  dueDay: z.number().int().min(1).max(31).nullable().default(null),
  institutionCode: z.string().trim().max(32).nullable().default(null),
  colorToken: z.string().min(1).default('emerald'),
  iconKey: z.string().min(1).default('wallet'),
  textColorMode: WalletTextColorModeSchema.default('auto'),
  showNameOnCard: z.boolean().default(true),
  showLogoOnCard: z.boolean().default(true),
  emoneyIssuer: EmoneyIssuerSchema.nullable().default(null),
  cardUidHash: z.string().max(128).nullable().default(null),
  cardLast4: z.string().max(4).nullable().default(null),
  lastNfcSyncedAt: IsoDateTimeSchema.nullable().default(null),
  isArchived: z.boolean().default(false),
  createdAt: IsoDateTimeSchema,
});
export type WalletEntity = z.infer<typeof WalletEntitySchema>;

export const CategoryEntitySchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1).max(60),
  txKind: z.enum(['expense', 'income']),
  budgetBucket: BudgetBucketSchema.default('wants'),
  iconKey: z.string().min(1),
  colorToken: z.string().min(1).default('slate'),
  isSystem: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
});
export type CategoryEntity = z.infer<typeof CategoryEntitySchema>;

export const TransactionEntitySchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  walletId: z.string().uuid(),
  counterpartyWalletId: z.string().uuid().nullable().default(null),
  categoryId: z.string().uuid().nullable().default(null),
  type: TxTypeSchema,
  amountMinor: SafePositiveMinorSchema,
  currencyCode: CurrencyCodeSchema.default('IDR'),
  fxRateToBase: z.number().positive().default(1),
  baseAmountMinor: SafePositiveMinorSchema,
  feeMinor: SafeNonNegativeMinorSchema.default(0),
  adjustmentDirection: z.enum(['in', 'out']).nullable().default(null),
  splitBillAdvanceMinor: SafeNonNegativeMinorSchema.default(0),
  occurredAt: IsoDateTimeSchema,
  merchantName: z.string().trim().max(120).nullable().default(null),
  note: z.string().trim().max(500).nullable().default(null),
  source: TxSourceSchema.default('manual'),
  dedupeHash: z.string().nullable().default(null),
  transferGroupId: z.string().uuid().nullable().default(null),
  recurringRuleId: z.string().uuid().nullable().default(null),
  installmentGroupId: z.string().uuid().nullable().default(null),
  installmentIndex: z.number().int().min(1).nullable().default(null),
  installmentTotal: z.number().int().min(1).nullable().default(null),
  isSplitParent: z.boolean().default(false),
  createdBy: z.string().min(1),
  createdAt: IsoDateTimeSchema,
});
export type TransactionEntity = z.infer<typeof TransactionEntitySchema>;

export const TransactionSplitEntitySchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  transactionId: z.string().uuid(),
  categoryId: z.string().uuid(),
  amountMinor: SafePositiveMinorSchema,
  note: z.string().trim().max(240).nullable().default(null),
});
export type TransactionSplitEntity = z.infer<typeof TransactionSplitEntitySchema>;

export const BudgetEntitySchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  categoryId: z.string().uuid().nullable().default(null),
  cycleKey: z.string().regex(/^\d{4}-\d{2}$/),
  limitMinor: SafeNonNegativeMinorSchema,
  alertThresholdPct: z.number().int().min(1).max(100).default(80),
});
export type BudgetEntity = z.infer<typeof BudgetEntitySchema>;

export const AutoCategoryRuleEntitySchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  pattern: z.string().trim().min(1).max(128),
  matchType: z.enum(['contains', 'regex']).default('contains'),
  categoryId: z.string().uuid(),
  priority: z.number().int().default(100),
  hitCount: z.number().int().min(0).default(0),
  isEnabled: z.boolean().default(true),
});
export type AutoCategoryRuleEntity = z.infer<typeof AutoCategoryRuleEntitySchema>;

export const DebtReceivableEntitySchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  kind: z.enum(['debt', 'receivable']),
  personName: z.string().trim().min(1).max(80),
  principalMinor: SafePositiveMinorSchema,
  remainingMinor: SafeNonNegativeMinorSchema,
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  sourceTransactionId: z.string().uuid().nullable().default(null),
  note: z.string().trim().max(300).nullable().default(null),
  isSettled: z.boolean().default(false),
});
export type DebtReceivableEntity = z.infer<typeof DebtReceivableEntitySchema>;

export const CoupleLoanSchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  lenderUserId: z.string().uuid(),
  borrowerUserId: z.string().uuid(),
  principalMinor: SafePositiveMinorSchema,
  remainingMinor: SafeNonNegativeMinorSchema,
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  note: z.string().trim().max(300).nullable().default(null),
  status: z.enum(['open', 'settled']).default('open'),
});
export type CoupleLoanEntity = z.infer<typeof CoupleLoanSchema>;

export const CoupleLoanPaymentSchema = SyncMetadataSchema.extend({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  loanId: z.string().uuid(),
  amountMinor: SafePositiveMinorSchema,
  paidAt: IsoDateTimeSchema,
  transactionId: z.string().uuid().nullable().default(null),
});
export type CoupleLoanPaymentEntity = z.infer<typeof CoupleLoanPaymentSchema>;

export const SyncOutboxTableSchema = z.enum([
  'workspaces',
  'workspace_members',
  'wallet_groups',
  'wallets',
  'categories',
  'transactions',
  'transaction_splits',
  'budgets',
  'auto_category_rules',
  'debts_receivables',
  'debt_payments',
  'investment_holdings',
  'goals',
  'bills_subscriptions',
  'allocation_pockets',
  'couple_loans',
  'couple_loan_payments',
  'credit_card_statements',
  'duplicate_dismissals',
  'emoney_terminals',
  'workspace_invites',
]);
export type SyncOutboxTable = z.infer<typeof SyncOutboxTableSchema>;

export const SyncOutboxMutationSchema = z.object({
  mutationId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  tableName: SyncOutboxTableSchema,
  recordId: z.string().uuid(),
  operation: z.enum(['upsert', 'soft_delete']),
  payloadJson: z.string().min(2),
  createdAt: IsoDateTimeSchema,
  retryCount: z.number().int().min(0).default(0),
  lastError: z.string().nullable().default(null),
});
export type SyncOutboxMutation = z.infer<typeof SyncOutboxMutationSchema>;
