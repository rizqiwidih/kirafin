import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const workspacesTable = sqliteTable('workspaces', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull().default('personal'),
  baseCurrency: text('base_currency').notNull().default('IDR'),
  paydayDay: integer('payday_day').notNull().default(1),
  paydayWeekendShift: text('payday_weekend_shift').notNull().default('none'),
  budgetNeedsPct: integer('budget_needs_pct').notNull().default(50),
  budgetWantsPct: integer('budget_wants_pct').notNull().default(30),
  budgetSavingsPct: integer('budget_savings_pct').notNull().default(20),
  emergencyFundMonths: integer('emergency_fund_months').notNull().default(6),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const walletGroupsTable = sqliteTable('wallet_groups', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  name: text('name').notNull(),
  iconKey: text('icon_key').notNull().default('folder'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const walletsTable = sqliteTable('wallets', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  walletGroupId: text('wallet_group_id'),
  name: text('name').notNull(),
  type: text('type').notNull(),
  currencyCode: text('currency_code').notNull().default('IDR'),
  openingBalanceMinor: integer('opening_balance_minor').notNull().default(0),
  cachedBalanceMinor: integer('cached_balance_minor').notNull().default(0),
  includeInTotalBalance: integer('include_in_total_balance', { mode: 'boolean' })
    .notNull()
    .default(true),
  creditLimitMinor: integer('credit_limit_minor'),
  statementDay: integer('statement_day'),
  dueDay: integer('due_day'),
  institutionCode: text('institution_code'),
  colorToken: text('color_token').notNull().default('emerald'),
  iconKey: text('icon_key').notNull().default('wallet'),
  textColorMode: text('text_color_mode').notNull().default('auto'),
  showNameOnCard: integer('show_name_on_card', { mode: 'boolean' }).notNull().default(true),
  showLogoOnCard: integer('show_logo_on_card', { mode: 'boolean' }).notNull().default(true),
  emoneyIssuer: text('emoney_issuer'),
  cardUidHash: text('card_uid_hash'),
  cardLast4: text('card_last4'),
  lastNfcSyncedAt: text('last_nfc_synced_at'),
  isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const walletLocalMediaTable = sqliteTable('wallet_local_media', {
  walletId: text('wallet_id').primaryKey(),
  cardImageUri: text('card_image_uri'),
  logoImageUri: text('logo_image_uri'),
  computedLuminance: real('computed_luminance'),
  updatedAt: text('updated_at').notNull(),
});

export const categoriesTable = sqliteTable('categories', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  name: text('name').notNull(),
  txKind: text('tx_kind').notNull(),
  budgetBucket: text('budget_bucket').notNull().default('wants'),
  iconKey: text('icon_key').notNull(),
  colorToken: text('color_token').notNull().default('slate'),
  isSystem: integer('is_system', { mode: 'boolean' }).notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const transactionsTable = sqliteTable('transactions', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  walletId: text('wallet_id').notNull(),
  counterpartyWalletId: text('counterparty_wallet_id'),
  categoryId: text('category_id'),
  type: text('type').notNull(),
  amountMinor: integer('amount_minor').notNull(),
  currencyCode: text('currency_code').notNull().default('IDR'),
  fxRateToBase: real('fx_rate_to_base').notNull().default(1),
  baseAmountMinor: integer('base_amount_minor').notNull(),
  feeMinor: integer('fee_minor').notNull().default(0),
  adjustmentDirection: text('adjustment_direction'),
  splitBillAdvanceMinor: integer('split_bill_advance_minor').notNull().default(0),
  occurredAt: text('occurred_at').notNull(),
  merchantName: text('merchant_name'),
  note: text('note'),
  source: text('source').notNull().default('manual'),
  dedupeHash: text('dedupe_hash'),
  transferGroupId: text('transfer_group_id'),
  recurringRuleId: text('recurring_rule_id'),
  installmentGroupId: text('installment_group_id'),
  installmentIndex: integer('installment_index'),
  installmentTotal: integer('installment_total'),
  isSplitParent: integer('is_split_parent', { mode: 'boolean' }).notNull().default(false),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const transactionSplitsTable = sqliteTable('transaction_splits', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  transactionId: text('transaction_id').notNull(),
  categoryId: text('category_id').notNull(),
  amountMinor: integer('amount_minor').notNull(),
  note: text('note'),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const budgetsTable = sqliteTable('budgets', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  categoryId: text('category_id'),
  cycleKey: text('cycle_key').notNull(),
  limitMinor: integer('limit_minor').notNull(),
  alertThresholdPct: integer('alert_threshold_pct').notNull().default(80),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const autoCategoryRulesTable = sqliteTable('auto_category_rules', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  pattern: text('pattern').notNull(),
  matchType: text('match_type').notNull().default('contains'),
  categoryId: text('category_id').notNull(),
  priority: integer('priority').notNull().default(100),
  hitCount: integer('hit_count').notNull().default(0),
  isEnabled: integer('is_enabled', { mode: 'boolean' }).notNull().default(true),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const debtsReceivablesTable = sqliteTable('debts_receivables', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  kind: text('kind').notNull(),
  personName: text('person_name').notNull(),
  principalMinor: integer('principal_minor').notNull(),
  remainingMinor: integer('remaining_minor').notNull(),
  dueDate: text('due_date'),
  sourceTransactionId: text('source_transaction_id'),
  note: text('note'),
  isSettled: integer('is_settled', { mode: 'boolean' }).notNull().default(false),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const debtPaymentsTable = sqliteTable('debt_payments', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  debtId: text('debt_id').notNull(),
  walletId: text('wallet_id').notNull(),
  transactionId: text('transaction_id'),
  amountMinor: integer('amount_minor').notNull(),
  paidAt: text('paid_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const coupleLoansTable = sqliteTable('couple_loans', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  lenderUserId: text('lender_user_id').notNull(),
  borrowerUserId: text('borrower_user_id').notNull(),
  principalMinor: integer('principal_minor').notNull(),
  remainingMinor: integer('remaining_minor').notNull(),
  dueDate: text('due_date'),
  note: text('note'),
  status: text('status').notNull().default('open'),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const coupleLoanPaymentsTable = sqliteTable('couple_loan_payments', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  loanId: text('loan_id').notNull(),
  amountMinor: integer('amount_minor').notNull(),
  paidAt: text('paid_at').notNull(),
  transactionId: text('transaction_id'),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const creditCardStatementsTable = sqliteTable('credit_card_statements', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  walletId: text('wallet_id').notNull(),
  cycleKey: text('cycle_key').notNull(),
  statementMinor: integer('statement_minor').notNull(),
  minimumDueMinor: integer('minimum_due_minor').notNull(),
  closeDate: text('close_date').notNull(),
  dueDate: text('due_date').notNull(),
  paidAt: text('paid_at'),
  paymentTransactionId: text('payment_transaction_id'),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const duplicateDismissalsTable = sqliteTable('duplicate_dismissals', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  signature: text('signature').notNull(),
  kind: text('kind').notNull().default('pair'),
  transactionId: text('transaction_id'),
  dismissedBy: text('dismissed_by'),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const emoneyTerminalsTable = sqliteTable('emoney_terminals', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  terminalId: text('terminal_id').notNull(),
  label: text('label').notNull(),
  categoryId: text('category_id'),
  lastSeenAt: text('last_seen_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const syncOutboxTable = sqliteTable('sync_outbox', {
  mutationId: text('mutation_id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  tableName: text('table_name').notNull(),
  recordId: text('record_id').notNull(),
  operation: text('operation').notNull(),
  payloadJson: text('payload_json').notNull(),
  createdAt: text('created_at').notNull(),
  retryCount: integer('retry_count').notNull().default(0),
  lastError: text('last_error'),
});

export const syncCursorsTable = sqliteTable('sync_cursors', {
  workspaceId: text('workspace_id').primaryKey(),
  lastPulledAt: text('last_pulled_at').notNull(),
});

export const workspaceMembersTable = sqliteTable('workspace_members', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  userId: text('user_id').notNull(),
  role: text('role').notNull(),
  joinedAt: text('joined_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
});

export const workspaceInvitesTable = sqliteTable('workspace_invites', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  inviteCode: text('invite_code').notNull(),
  role: text('role').notNull(),
  createdBy: text('created_by').notNull(),
  expiresAt: text('expires_at').notNull(),
  maxUses: integer('max_uses').notNull().default(1),
  usedCount: integer('used_count').notNull().default(0),
  revokedAt: text('revoked_at'),
  createdAt: text('created_at').notNull(),
});

export const notificationRulesTable = sqliteTable('notification_rules', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  packageName: text('package_name').notNull(),
  providerName: text('provider_name').notNull(),
  defaultWalletId: text('default_wallet_id'),
  txType: text('tx_type').notNull(),
  amountRegex: text('amount_regex').notNull(),
  merchantRegex: text('merchant_regex'),
  includeKeywordsJson: text('include_keywords_json').notNull().default('[]'),
  excludeKeywordsJson: text('exclude_keywords_json').notNull().default('[]'),
  isBuiltin: integer('is_builtin', { mode: 'boolean' }).notNull().default(false),
  isEnabled: integer('is_enabled', { mode: 'boolean' }).notNull().default(true),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const notificationDraftsTable = sqliteTable('notification_drafts', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  packageName: text('package_name').notNull(),
  rawTitle: text('raw_title').notNull(),
  rawBody: text('raw_body').notNull(),
  parsedType: text('parsed_type').notNull(),
  parsedAmountMinor: integer('parsed_amount_minor').notNull(),
  parsedMerchant: text('parsed_merchant'),
  matchedWalletId: text('matched_wallet_id'),
  suggestedCategoryId: text('suggested_category_id'),
  dedupeHash: text('dedupe_hash').notNull(),
  status: text('status').notNull().default('pending'),
  receivedAt: text('received_at').notNull(),
});

export const notificationAppSettingsTable = sqliteTable('notification_app_settings', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  packageName: text('package_name').notNull(),
  appLabel: text('app_label'),
  kind: text('kind').notNull().default('other'),
  isEnabled: integer('is_enabled', { mode: 'boolean' }).notNull().default(true),
  updatedAt: text('updated_at').notNull(),
});

export const monthlyEvaluationNotesTable = sqliteTable('monthly_evaluation_notes', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  monthKey: text('month_key').notNull(),
  note: text('note').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const notificationRawDraftsTable = sqliteTable('notification_raw_drafts', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  packageName: text('package_name').notNull(),
  appLabel: text('app_label'),
  title: text('title').notNull(),
  body: text('body').notNull(),
  dedupeHash: text('dedupe_hash').notNull(),
  status: text('status').notNull().default('pending'),
  receivedAt: text('received_at').notNull(),
});

export const investmentHoldingsTable = sqliteTable('investment_holdings', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  walletId: text('wallet_id').notNull(),
  assetClass: text('asset_class').notNull(),
  symbol: text('symbol').notNull(),
  displayName: text('display_name').notNull(),
  quantity: real('quantity').notNull().default(0),
  avgBuyPriceMinor: integer('avg_buy_price_minor').notNull().default(0),
  manualPriceMinor: integer('manual_price_minor'),
  currencyCode: text('currency_code').notNull().default('IDR'),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const goalsTable = sqliteTable('goals', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  linkedWalletId: text('linked_wallet_id'),
  name: text('name').notNull(),
  targetMinor: integer('target_minor').notNull(),
  savedMinor: integer('saved_minor').notNull().default(0),
  targetDate: text('target_date'),
  isEmergencyFund: integer('is_emergency_fund', { mode: 'boolean' }).notNull().default(false),
  iconKey: text('icon_key').notNull().default('target'),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const billsSubscriptionsTable = sqliteTable('bills_subscriptions', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  walletId: text('wallet_id'),
  categoryId: text('category_id'),
  name: text('name').notNull(),
  provider: text('provider'),
  amountMinor: integer('amount_minor').notNull(),
  previousAmountMinor: integer('previous_amount_minor'),
  billingDay: integer('billing_day').notNull(),
  cadence: text('cadence').notNull().default('monthly'),
  remindDaysBeforeJson: text('remind_days_before_json').notNull().default('[3,1]'),
  nextDueDate: text('next_due_date').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const allocationPocketsTable = sqliteTable('allocation_pockets', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  kind: text('kind').notNull(),
  name: text('name').notNull(),
  percentageBps: integer('percentage_bps').notNull(),
  accumulatedMinor: integer('accumulated_minor').notNull().default(0),
  autoAllocateOnIncome: integer('auto_allocate_on_income', { mode: 'boolean' })
    .notNull()
    .default(true),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at'),
  version: integer('version').notNull().default(1),
  updatedByDeviceId: text('updated_by_device_id').notNull().default('local'),
});

export const marketRatesTable = sqliteTable('market_rates', {
  symbol: text('symbol').primaryKey(),
  rate: real('rate').notNull(),
  source: text('source').notNull(),
  fetchedAt: text('fetched_at').notNull(),
});

export const gamificationStatsTable = sqliteTable('gamification_stats', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  userId: text('user_id').notNull(),
  currentStreakDays: integer('current_streak_days').notNull().default(0),
  longestStreakDays: integer('longest_streak_days').notNull().default(0),
  lastLoggedDate: text('last_logged_date'),
  netWorthTier: text('net_worth_tier').notNull().default('Beginner'),
  updatedAt: text('updated_at').notNull(),
});
