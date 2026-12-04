import {
  type AssetClass,
  AutoCategoryRuleEntitySchema,
  applyLoanPayment,
  BUILTIN_INDONESIAN_NOTIFICATION_RULES,
  type BudgetBucket,
  BudgetEntitySchema,
  buildDefaultCategorySeeds,
  buildSplitBillPlan,
  computeReconciliationDelta,
  DebtReceivableEntitySchema,
  type EmoneyIssuer,
  generateUuidV7,
  getDefaultIncludeInTotalBalance,
  type Locale,
  type MemberRole,
  type NotificationRuleSpec,
  recomputeWalletBalance,
  type SplitBillMode,
  type SplitBillParticipantInput,
  SyncOutboxMutationSchema,
  type SyncOutboxTable,
  type TransactionEntity,
  TransactionEntitySchema,
  TransactionSplitEntitySchema,
  type TransactionSplitPart,
  type TxSource,
  type TxType,
  validateTransactionSplits,
  WalletEntitySchema,
  WalletGroupEntitySchema,
  type WalletTextColorMode,
  type WalletType,
  WorkspaceEntitySchema,
  type WorkspaceType,
} from '@kirafin/core';
import { and, desc, eq, inArray, isNull, lt } from 'drizzle-orm';
import { getMobileDb, getMobileSqlite } from './client';
import {
  allocationPocketsTable,
  autoCategoryRulesTable,
  billsSubscriptionsTable,
  budgetsTable,
  categoriesTable,
  coupleLoanPaymentsTable,
  coupleLoansTable,
  creditCardStatementsTable,
  debtPaymentsTable,
  debtsReceivablesTable,
  duplicateDismissalsTable,
  emoneyTerminalsTable,
  gamificationStatsTable,
  goalsTable,
  investmentHoldingsTable,
  marketRatesTable,
  monthlyEvaluationNotesTable,
  notificationAppSettingsTable,
  notificationDraftsTable,
  notificationRawDraftsTable,
  notificationRulesTable,
  syncCursorsTable,
  syncOutboxTable,
  transactionSplitsTable,
  transactionsTable,
  walletGroupsTable,
  walletLocalMediaTable,
  walletsTable,
  workspaceInvitesTable,
  workspaceMembersTable,
  workspacesTable,
} from './schema';

// Every local table that carries a workspace_id. Used to decide whether a
// workspace is an empty bootstrap shell and to prune it without orphans.
const WORKSPACE_SCOPED_TABLES = [
  'workspace_invites',
  'wallet_groups',
  'wallets',
  'categories',
  'transactions',
  'transaction_splits',
  'budgets',
  'auto_category_rules',
  'recurring_rules',
  'bills_subscriptions',
  'goals',
  'debts_receivables',
  'debt_payments',
  'investment_holdings',
  'allocation_pockets',
  'notification_rules',
  'notification_drafts',
  'notification_raw_drafts',
  'notification_app_settings',
  'monthly_evaluation_notes',
  'couple_loans',
  'couple_loan_payments',
  'credit_card_statements',
  'duplicate_dismissals',
  'emoney_terminals',
  'gamification_stats',
] as const;

// Children before parents so foreign keys never block the prune.
const WORKSPACE_DELETE_ORDER = [
  'transaction_splits',
  'transactions',
  'debt_payments',
  'debts_receivables',
  'couple_loan_payments',
  'couple_loans',
  'credit_card_statements',
  'bills_subscriptions',
  'recurring_rules',
  'auto_category_rules',
  'budgets',
  'goals',
  'investment_holdings',
  'allocation_pockets',
  'notification_rules',
  'notification_drafts',
  'notification_raw_drafts',
  'notification_app_settings',
  'monthly_evaluation_notes',
  'duplicate_dismissals',
  'emoney_terminals',
  'gamification_stats',
  'workspace_invites',
  'workspace_members',
  'categories',
  'wallets',
  'wallet_groups',
  'sync_outbox',
  'sync_cursors',
] as const;

function appendOutboxSync(
  workspaceId: string,
  tableName: SyncOutboxTable,
  recordId: string,
  operation: 'upsert' | 'soft_delete',
  payload: unknown,
  nowIso: string,
) {
  const db = getMobileDb();
  const entry = SyncOutboxMutationSchema.parse({
    mutationId: generateUuidV7(),
    workspaceId,
    tableName,
    recordId,
    operation,
    payloadJson: JSON.stringify(payload),
    createdAt: nowIso,
    retryCount: 0,
    lastError: null,
  });
  db.insert(syncOutboxTable).values(entry).run();
}

function recomputeAndPersistWalletBalance(workspaceId: string, walletId: string) {
  const db = getMobileDb();
  const wallet = db
    .select()
    .from(walletsTable)
    .where(and(eq(walletsTable.id, walletId), eq(walletsTable.workspaceId, workspaceId)))
    .get();
  if (!wallet) return;

  const txs = db
    .select()
    .from(transactionsTable)
    .where(eq(transactionsTable.workspaceId, workspaceId))
    .all();

  const repayments = db
    .select()
    .from(debtPaymentsTable)
    .where(eq(debtPaymentsTable.workspaceId, workspaceId))
    .all();

  const debtMap = new Map(
    db
      .select()
      .from(debtsReceivablesTable)
      .where(eq(debtsReceivablesTable.workspaceId, workspaceId))
      .all()
      .map((d) => [d.id, d.kind as 'debt' | 'receivable']),
  );

  const nextBalance = recomputeWalletBalance({
    walletId,
    openingBalanceMinor: wallet.openingBalanceMinor,
    transactions: txs.map((t) => ({
      id: t.id,
      walletId: t.walletId,
      counterpartyWalletId: t.counterpartyWalletId,
      type: t.type as TxType,
      amountMinor: t.amountMinor,
      feeMinor: t.feeMinor,
      adjustmentDirection: (t.adjustmentDirection as 'in' | 'out' | null) ?? null,
      splitBillAdvanceMinor: t.splitBillAdvanceMinor,
      deletedAt: t.deletedAt,
    })),
    debtRepayments: repayments.map((p) => ({
      walletId: p.walletId,
      kind: debtMap.get(p.debtId) ?? 'receivable',
      amountMinor: p.amountMinor,
      deletedAt: p.deletedAt,
    })),
  });

  db.update(walletsTable)
    .set({ cachedBalanceMinor: nextBalance })
    .where(eq(walletsTable.id, walletId))
    .run();
}

export const mobileRepository = {
  createWorkspaceWithDefaults(params: {
    name: string;
    type?: WorkspaceType;
    locale: Locale;
    userId: string;
    openingWalletName?: string;
    openingBalanceMinor?: number;
    paydayDay?: number;
    deviceId?: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const deviceId = params.deviceId ?? 'mobile-local';
    const workspaceId = generateUuidV7();
    const walletId = generateUuidV7();

    const workspace = WorkspaceEntitySchema.parse({
      id: workspaceId,
      name: params.name,
      type: params.type ?? 'personal',
      baseCurrency: 'IDR',
      paydayDay: params.paydayDay ?? 1,
      paydayWeekendShift: 'none',
      budgetNeedsPct: 50,
      budgetWantsPct: 30,
      budgetSavingsPct: 20,
      emergencyFundMonths: 6,
      createdBy: params.userId,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: deviceId,
    });

    const initialWallet = WalletEntitySchema.parse({
      id: walletId,
      workspaceId,
      name: params.openingWalletName ?? (params.locale === 'id' ? 'Dompet Utama' : 'Main Cash'),
      type: 'cash',
      currencyCode: 'IDR',
      openingBalanceMinor: params.openingBalanceMinor ?? 0,
      cachedBalanceMinor: params.openingBalanceMinor ?? 0,
      creditLimitMinor: null,
      statementDay: null,
      dueDay: null,
      institutionCode: null,
      colorToken: 'emerald',
      iconKey: 'wallet',
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: deviceId,
    });

    const categorySeeds = buildDefaultCategorySeeds({
      workspaceId,
      locale: params.locale,
      nowIso,
      generateId: generateUuidV7,
    });

    sqlite.withTransactionSync(() => {
      db.insert(workspacesTable).values(workspace).run();
      appendOutboxSync(workspaceId, 'workspaces', workspaceId, 'upsert', workspace, nowIso);

      db.insert(walletsTable).values(initialWallet).run();
      appendOutboxSync(workspaceId, 'wallets', walletId, 'upsert', initialWallet, nowIso);

      for (const category of categorySeeds) {
        db.insert(categoriesTable).values(category).run();
        appendOutboxSync(workspaceId, 'categories', category.id, 'upsert', category, nowIso);
      }
    });

    return { workspace, initialWallet, categories: categorySeeds };
  },

  listWorkspaces() {
    const db = getMobileDb();
    return db.select().from(workspacesTable).where(isNull(workspacesTable.deletedAt)).all();
  },

  rebindOfflineUserToAuthenticatedUser(authUserId: string) {
    if (!authUserId || authUserId === 'offline-local-user') return;
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();

    sqlite.withTransactionSync(() => {
      db.update(workspacesTable)
        .set({ createdBy: authUserId })
        .where(eq(workspacesTable.createdBy, 'offline-local-user'))
        .run();

      db.update(transactionsTable)
        .set({ createdBy: authUserId })
        .where(eq(transactionsTable.createdBy, 'offline-local-user'))
        .run();

      db.update(workspaceInvitesTable)
        .set({ createdBy: authUserId })
        .where(eq(workspaceInvitesTable.createdBy, 'offline-local-user'))
        .run();

      const outboxRows = db.select().from(syncOutboxTable).all();
      for (const row of outboxRows) {
        if (row.payloadJson.includes('offline-local-user') || row.lastError) {
          const parsed = JSON.parse(row.payloadJson) as Record<string, unknown>;
          for (const [k, v] of Object.entries(parsed)) {
            if (v === 'offline-local-user') {
              parsed[k] = authUserId;
            }
          }
          db.update(syncOutboxTable)
            .set({
              payloadJson: JSON.stringify(parsed),
              retryCount: 0,
              lastError: null,
            })
            .where(eq(syncOutboxTable.mutationId, row.mutationId))
            .run();
        }
      }

      const localWorkspaces = db
        .select()
        .from(workspacesTable)
        .where(isNull(workspacesTable.deletedAt))
        .all();
      for (const ws of localWorkspaces) {
        const existingMember = db
          .select()
          .from(workspaceMembersTable)
          .where(
            and(
              eq(workspaceMembersTable.workspaceId, ws.id),
              eq(workspaceMembersTable.userId, authUserId),
            ),
          )
          .get();
        if (!existingMember) {
          db.insert(workspaceMembersTable)
            .values({
              id: generateUuidV7(),
              workspaceId: ws.id,
              userId: authUserId,
              role: 'owner',
              joinedAt: nowIso,
              updatedAt: nowIso,
              deletedAt: null,
            })
            .run();
        }
      }
    });
  },

  isWorkspaceEffectivelyEmpty(workspaceId: string): boolean {
    const sqlite = getMobileSqlite();
    const escaped = workspaceId.replace(/'/g, "''");

    // Any row in any workspace-scoped table (including soft-deleted tombstones
    // and queued changes) means this is not a disposable bootstrap workspace.
    for (const table of WORKSPACE_SCOPED_TABLES) {
      const row = sqlite.getFirstSync<{ one: number }>(
        `SELECT 1 AS one FROM ${table} WHERE workspace_id = '${escaped}' LIMIT 1`,
      );
      if (row) return false;
    }

    // Bootstrap creation queues only the workspace, its first wallet, its default
    // categories, and the creator membership. Any other queued mutation means
    // the user has real data and the workspace must not be pruned.
    const bootstrapTables = new Set(['workspaces', 'wallets', 'categories', 'workspace_members']);
    const db = getMobileDb();
    const outboxRows = db
      .select()
      .from(syncOutboxTable)
      .where(eq(syncOutboxTable.workspaceId, workspaceId))
      .all();
    return outboxRows.every((row) => bootstrapTables.has(row.tableName));
  },

  deleteLocalEmptyBootstrapWorkspace(workspaceId: string) {
    const sqlite = getMobileSqlite();
    const escaped = workspaceId.replace(/'/g, "''");
    sqlite.withTransactionSync(() => {
      sqlite.execSync(
        `DELETE FROM wallet_local_media WHERE wallet_id IN ` +
          `(SELECT id FROM wallets WHERE workspace_id = '${escaped}');`,
      );
      for (const table of WORKSPACE_DELETE_ORDER) {
        sqlite.execSync(`DELETE FROM ${table} WHERE workspace_id = '${escaped}';`);
      }
      sqlite.execSync(`DELETE FROM workspaces WHERE id = '${escaped}';`);
    });
  },

  upsertLocalWorkspaceFromCloud(
    workspace: typeof workspacesTable.$inferInsert,
    memberRole: MemberRole,
    userId: string,
  ) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    sqlite.withTransactionSync(() => {
      const existing = db
        .select()
        .from(workspacesTable)
        .where(eq(workspacesTable.id, workspace.id))
        .get();
      if (existing) {
        db.update(workspacesTable).set(workspace).where(eq(workspacesTable.id, workspace.id)).run();
      } else {
        db.insert(workspacesTable).values(workspace).run();
      }

      const existingMember = db
        .select()
        .from(workspaceMembersTable)
        .where(
          and(
            eq(workspaceMembersTable.workspaceId, workspace.id),
            eq(workspaceMembersTable.userId, userId),
          ),
        )
        .get();
      if (existingMember) {
        db.update(workspaceMembersTable)
          .set({ role: memberRole, updatedAt: nowIso, deletedAt: null })
          .where(eq(workspaceMembersTable.id, existingMember.id))
          .run();
      } else {
        db.insert(workspaceMembersTable)
          .values({
            id: generateUuidV7(),
            workspaceId: workspace.id,
            userId,
            role: memberRole,
            joinedAt: nowIso,
            updatedAt: nowIso,
            deletedAt: null,
          })
          .run();
      }
    });
  },

  deleteWorkspaceWithOutbox(workspaceId: string): void {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const existing = db
      .select()
      .from(workspacesTable)
      .where(and(eq(workspacesTable.id, workspaceId), isNull(workspacesTable.deletedAt)))
      .get();
    if (!existing) return;
    const nowIso = new Date().toISOString();
    const deleted = {
      ...existing,
      deletedAt: nowIso,
      updatedAt: nowIso,
      version: existing.version + 1,
    };
    sqlite.withTransactionSync(() => {
      db.update(workspacesTable).set(deleted).where(eq(workspacesTable.id, workspaceId)).run();
      appendOutboxSync(workspaceId, 'workspaces', workspaceId, 'soft_delete', deleted, nowIso);
    });
  },

  listWallets(params: { workspaceId: string; role: MemberRole; userId: string }) {
    const db = getMobileDb();
    return db
      .select()
      .from(walletsTable)
      .where(and(eq(walletsTable.workspaceId, params.workspaceId), isNull(walletsTable.deletedAt)))
      .all();
  },

  createWallet(params: {
    workspaceId: string;
    walletGroupId?: string | null;
    name: string;
    type: WalletType;
    openingBalanceMinor: number;
    currencyCode?: string;
    includeInTotalBalance?: boolean;
    creditLimitMinor?: number | null;
    statementDay?: number | null;
    dueDay?: number | null;
    institutionCode?: string | null;
    colorToken?: string;
    iconKey?: string;
    textColorMode?: WalletTextColorMode;
    showNameOnCard?: boolean;
    showLogoOnCard?: boolean;
    emoneyIssuer?: EmoneyIssuer | null;
    cardUidHash?: string | null;
    cardLast4?: string | null;
    lastNfcSyncedAt?: string | null;
    deviceId?: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const workspace = db
      .select()
      .from(workspacesTable)
      .where(eq(workspacesTable.id, params.workspaceId))
      .get();
    const baseCurrency = workspace?.baseCurrency ?? 'IDR';
    const currencyCode = params.currencyCode ?? baseCurrency;
    // Until transaction entry collects an explicit FX rate, a wallet must stay
    // in the workspace base currency so cached balances remain additive.
    if (currencyCode !== baseCurrency) {
      throw new Error(
        `Wallet currency ${currencyCode} needs an FX rate; only ${baseCurrency} is supported.`,
      );
    }
    const wallet = WalletEntitySchema.parse({
      id: generateUuidV7(),
      workspaceId: params.workspaceId,
      walletGroupId: params.walletGroupId ?? null,
      name: params.name,
      type: params.type,
      currencyCode,
      openingBalanceMinor: params.openingBalanceMinor,
      cachedBalanceMinor: params.openingBalanceMinor,
      includeInTotalBalance:
        params.includeInTotalBalance ?? getDefaultIncludeInTotalBalance(params.type),
      creditLimitMinor: params.creditLimitMinor ?? null,
      statementDay: params.statementDay ?? null,
      dueDay: params.dueDay ?? null,
      institutionCode: params.institutionCode ?? null,
      colorToken: params.colorToken ?? 'emerald',
      iconKey: params.iconKey ?? 'wallet',
      textColorMode: params.textColorMode ?? 'auto',
      showNameOnCard: params.showNameOnCard ?? true,
      showLogoOnCard: params.showLogoOnCard ?? true,
      emoneyIssuer: params.emoneyIssuer ?? null,
      cardUidHash: params.cardUidHash ?? null,
      cardLast4: params.cardLast4 ?? null,
      lastNfcSyncedAt: params.lastNfcSyncedAt ?? null,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: params.deviceId ?? 'mobile-local',
    });

    sqlite.withTransactionSync(() => {
      db.insert(walletsTable).values(wallet).run();
      appendOutboxSync(params.workspaceId, 'wallets', wallet.id, 'upsert', wallet, nowIso);
    });

    return wallet;
  },

  updateWalletWithOutbox(params: {
    workspaceId: string;
    walletId: string;
    name?: string;
    type?: WalletType;
    currencyCode?: string;
    walletGroupId?: string | null;
    includeInTotalBalance?: boolean;
    creditLimitMinor?: number | null;
    statementDay?: number | null;
    dueDay?: number | null;
    institutionCode?: string | null;
    colorToken?: string;
    iconKey?: string;
    textColorMode?: WalletTextColorMode;
    showNameOnCard?: boolean;
    showLogoOnCard?: boolean;
    emoneyIssuer?: EmoneyIssuer | null;
    cardUidHash?: string | null;
    cardLast4?: string | null;
    lastNfcSyncedAt?: string | null;
    isArchived?: boolean;
    deviceId?: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const existing = db
      .select()
      .from(walletsTable)
      .where(
        and(eq(walletsTable.id, params.walletId), eq(walletsTable.workspaceId, params.workspaceId)),
      )
      .get();
    if (!existing || existing.deletedAt) return null;

    const nowIso = new Date().toISOString();
    const updated = WalletEntitySchema.parse({
      ...existing,
      walletGroupId:
        params.walletGroupId !== undefined ? params.walletGroupId : existing.walletGroupId,
      name: params.name !== undefined ? params.name.trim() : existing.name,
      type: params.type ?? (existing.type as WalletType),
      currencyCode: params.currencyCode ?? existing.currencyCode,
      includeInTotalBalance:
        params.includeInTotalBalance !== undefined
          ? params.includeInTotalBalance
          : existing.includeInTotalBalance,
      creditLimitMinor:
        params.creditLimitMinor !== undefined ? params.creditLimitMinor : existing.creditLimitMinor,
      statementDay: params.statementDay !== undefined ? params.statementDay : existing.statementDay,
      dueDay: params.dueDay !== undefined ? params.dueDay : existing.dueDay,
      institutionCode:
        params.institutionCode !== undefined ? params.institutionCode : existing.institutionCode,
      colorToken: params.colorToken ?? existing.colorToken,
      iconKey: params.iconKey ?? existing.iconKey,
      textColorMode: (params.textColorMode ?? existing.textColorMode) as WalletTextColorMode,
      showNameOnCard:
        params.showNameOnCard !== undefined ? params.showNameOnCard : existing.showNameOnCard,
      showLogoOnCard:
        params.showLogoOnCard !== undefined ? params.showLogoOnCard : existing.showLogoOnCard,
      emoneyIssuer:
        params.emoneyIssuer !== undefined
          ? params.emoneyIssuer
          : (existing.emoneyIssuer as EmoneyIssuer | null),
      cardUidHash: params.cardUidHash !== undefined ? params.cardUidHash : existing.cardUidHash,
      cardLast4: params.cardLast4 !== undefined ? params.cardLast4 : existing.cardLast4,
      lastNfcSyncedAt:
        params.lastNfcSyncedAt !== undefined ? params.lastNfcSyncedAt : existing.lastNfcSyncedAt,
      isArchived: params.isArchived !== undefined ? params.isArchived : existing.isArchived,
      updatedAt: nowIso,
      version: existing.version + 1,
      updatedByDeviceId: params.deviceId ?? 'mobile-local',
    });

    sqlite.withTransactionSync(() => {
      db.update(walletsTable)
        .set(updated)
        .where(
          and(eq(walletsTable.id, updated.id), eq(walletsTable.workspaceId, updated.workspaceId)),
        )
        .run();
      appendOutboxSync(updated.workspaceId, 'wallets', updated.id, 'upsert', updated, nowIso);
    });
    return updated;
  },

  deleteWalletWithOutbox(params: { workspaceId: string; walletId: string; deviceId?: string }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const existing = db
      .select()
      .from(walletsTable)
      .where(
        and(eq(walletsTable.id, params.walletId), eq(walletsTable.workspaceId, params.workspaceId)),
      )
      .get();
    if (!existing) return;
    const nowIso = new Date().toISOString();
    const deleted = {
      ...existing,
      deletedAt: nowIso,
      updatedAt: nowIso,
      version: existing.version + 1,
      updatedByDeviceId: params.deviceId ?? 'mobile-local',
    };
    sqlite.withTransactionSync(() => {
      db.update(walletsTable)
        .set({ deletedAt: nowIso, updatedAt: nowIso, version: deleted.version })
        .where(eq(walletsTable.id, params.walletId))
        .run();
      db.delete(walletLocalMediaTable)
        .where(eq(walletLocalMediaTable.walletId, params.walletId))
        .run();
      appendOutboxSync(
        params.workspaceId,
        'wallets',
        params.walletId,
        'soft_delete',
        deleted,
        nowIso,
      );
    });
  },

  findEMoneyWalletByUidHash(params: { workspaceId: string; cardUidHash: string }) {
    const db = getMobileDb();
    return (
      db
        .select()
        .from(walletsTable)
        .where(
          and(
            eq(walletsTable.workspaceId, params.workspaceId),
            eq(walletsTable.cardUidHash, params.cardUidHash),
            isNull(walletsTable.deletedAt),
          ),
        )
        .get() ?? null
    );
  },

  listWalletGroups(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(walletGroupsTable)
      .where(
        and(eq(walletGroupsTable.workspaceId, workspaceId), isNull(walletGroupsTable.deletedAt)),
      )
      .all();
  },

  upsertWalletGroupWithOutbox(params: {
    id?: string;
    workspaceId: string;
    name: string;
    iconKey?: string;
    sortOrder?: number;
    deviceId?: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const groupId = params.id ?? generateUuidV7();
    const existing = db
      .select()
      .from(walletGroupsTable)
      .where(eq(walletGroupsTable.id, groupId))
      .get();
    const record = WalletGroupEntitySchema.parse({
      id: groupId,
      workspaceId: params.workspaceId,
      name: params.name.trim(),
      iconKey: params.iconKey ?? existing?.iconKey ?? 'folder',
      sortOrder: params.sortOrder ?? existing?.sortOrder ?? 0,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      updatedByDeviceId: params.deviceId ?? 'mobile-local',
    });

    sqlite.withTransactionSync(() => {
      if (existing) {
        db.update(walletGroupsTable).set(record).where(eq(walletGroupsTable.id, record.id)).run();
      } else {
        db.insert(walletGroupsTable).values(record).run();
      }
      appendOutboxSync(params.workspaceId, 'wallet_groups', record.id, 'upsert', record, nowIso);
    });
    return record;
  },

  deleteWalletGroupWithOutbox(params: { workspaceId: string; groupId: string; deviceId?: string }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const existing = db
      .select()
      .from(walletGroupsTable)
      .where(
        and(
          eq(walletGroupsTable.id, params.groupId),
          eq(walletGroupsTable.workspaceId, params.workspaceId),
        ),
      )
      .get();
    if (!existing) return;
    const nowIso = new Date().toISOString();
    const deleted = {
      ...existing,
      deletedAt: nowIso,
      updatedAt: nowIso,
      version: existing.version + 1,
      updatedByDeviceId: params.deviceId ?? 'mobile-local',
    };
    sqlite.withTransactionSync(() => {
      db.update(walletGroupsTable)
        .set({ deletedAt: nowIso, updatedAt: nowIso, version: deleted.version })
        .where(eq(walletGroupsTable.id, params.groupId))
        .run();
      db.update(walletsTable)
        .set({ walletGroupId: null, updatedAt: nowIso })
        .where(eq(walletsTable.walletGroupId, params.groupId))
        .run();
      appendOutboxSync(
        params.workspaceId,
        'wallet_groups',
        params.groupId,
        'soft_delete',
        deleted,
        nowIso,
      );
    });
  },

  listWalletLocalMediaMap() {
    const db = getMobileDb();
    const rows = db.select().from(walletLocalMediaTable).all();
    return Object.fromEntries(rows.map((row) => [row.walletId, row]));
  },

  upsertWalletLocalMedia(params: {
    walletId: string;
    cardImageUri?: string | null;
    logoImageUri?: string | null;
    computedLuminance?: number | null;
  }) {
    const db = getMobileDb();
    const existing = db
      .select()
      .from(walletLocalMediaTable)
      .where(eq(walletLocalMediaTable.walletId, params.walletId))
      .get();
    const row = {
      walletId: params.walletId,
      cardImageUri:
        params.cardImageUri !== undefined ? params.cardImageUri : (existing?.cardImageUri ?? null),
      logoImageUri:
        params.logoImageUri !== undefined ? params.logoImageUri : (existing?.logoImageUri ?? null),
      computedLuminance:
        params.computedLuminance !== undefined
          ? params.computedLuminance
          : (existing?.computedLuminance ?? null),
      updatedAt: new Date().toISOString(),
    };
    if (existing) {
      db.update(walletLocalMediaTable)
        .set(row)
        .where(eq(walletLocalMediaTable.walletId, params.walletId))
        .run();
    } else {
      db.insert(walletLocalMediaTable).values(row).run();
    }
    return row;
  },

  deleteWalletLocalMedia(walletId: string) {
    const db = getMobileDb();
    db.delete(walletLocalMediaTable).where(eq(walletLocalMediaTable.walletId, walletId)).run();
  },

  listCategories(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(categoriesTable)
      .where(and(eq(categoriesTable.workspaceId, workspaceId), isNull(categoriesTable.deletedAt)))
      .all();
  },

  listTransactions(params: {
    workspaceId: string;
    role: MemberRole;
    userId: string;
    limit?: number;
  }) {
    const db = getMobileDb();
    const accessibleWallets = this.listWallets({
      workspaceId: params.workspaceId,
      role: params.role,
      userId: params.userId,
    });
    const allowedWalletIds = accessibleWallets.map((w) => w.id);
    if (allowedWalletIds.length === 0) return [];

    const rows = db
      .select()
      .from(transactionsTable)
      .where(
        and(
          eq(transactionsTable.workspaceId, params.workspaceId),
          isNull(transactionsTable.deletedAt),
          inArray(transactionsTable.walletId, allowedWalletIds),
        ),
      )
      .orderBy(desc(transactionsTable.occurredAt))
      .all();

    return params.limit ? rows.slice(0, params.limit) : rows;
  },

  recordTransactionWithOutbox(params: {
    workspaceId: string;
    walletId: string;
    counterpartyWalletId?: string | null;
    categoryId?: string | null;
    type: TxType;
    amountMinor: number;
    feeMinor?: number;
    occurredAt?: string;
    merchantName?: string | null;
    note?: string | null;
    source?: TxSource;
    dedupeHash?: string | null;
    splits?: readonly TransactionSplitPart[];
    transactional?: boolean;
    fxRateToBase?: number;
    baseAmountMinor?: number;
    createdBy: string;
    deviceId?: string;
  }) {
    if (params.splits && params.splits.length > 0) {
      const splitCheck = validateTransactionSplits(params.amountMinor, params.splits);
      if (!splitCheck.valid) {
        throw new Error(splitCheck.reason);
      }
    }

    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const deviceId = params.deviceId ?? 'mobile-local';
    const txId = generateUuidV7();

    const wallet = db
      .select()
      .from(walletsTable)
      .where(
        and(eq(walletsTable.id, params.walletId), eq(walletsTable.workspaceId, params.workspaceId)),
      )
      .get();
    if (!wallet) {
      throw new Error('Wallet not found for transaction');
    }
    const workspace = db
      .select()
      .from(workspacesTable)
      .where(eq(workspacesTable.id, params.workspaceId))
      .get();
    const baseCurrency = workspace?.baseCurrency ?? 'IDR';

    let fxRateToBase = 1;
    let baseAmountMinor = params.amountMinor;
    if (wallet.currencyCode !== baseCurrency) {
      if (params.fxRateToBase && params.fxRateToBase > 0) {
        fxRateToBase = params.fxRateToBase;
        baseAmountMinor = params.baseAmountMinor ?? Math.round(params.amountMinor * fxRateToBase);
      } else if (params.baseAmountMinor && params.baseAmountMinor > 0) {
        baseAmountMinor = params.baseAmountMinor;
        fxRateToBase = baseAmountMinor / params.amountMinor;
      } else {
        throw new Error(
          `Transaksi dalam ${wallet.currencyCode} membutuhkan kurs ke ${baseCurrency} ` +
            '(fxRateToBase atau baseAmountMinor).',
        );
      }
    }

    const tx = TransactionEntitySchema.parse({
      id: txId,
      workspaceId: params.workspaceId,
      walletId: params.walletId,
      counterpartyWalletId: params.counterpartyWalletId ?? null,
      categoryId: params.splits && params.splits.length > 0 ? null : (params.categoryId ?? null),
      type: params.type,
      amountMinor: params.amountMinor,
      currencyCode: wallet.currencyCode,
      fxRateToBase,
      baseAmountMinor,
      feeMinor: params.feeMinor ?? 0,
      adjustmentDirection: null,
      splitBillAdvanceMinor: 0,
      occurredAt: params.occurredAt ?? nowIso,
      merchantName: params.merchantName ?? null,
      note: params.note ?? null,
      source: params.source ?? 'manual',
      dedupeHash: params.dedupeHash ?? null,
      transferGroupId: params.type === 'transfer' ? generateUuidV7() : null,
      recurringRuleId: null,
      installmentGroupId: null,
      installmentIndex: null,
      installmentTotal: null,
      isSplitParent: Boolean(params.splits && params.splits.length > 0),
      createdBy: params.createdBy,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: deviceId,
    });

    const persist = () => {
      db.insert(transactionsTable).values(tx).run();
      appendOutboxSync(params.workspaceId, 'transactions', tx.id, 'upsert', tx, nowIso);

      if (params.splits && params.splits.length > 0) {
        for (const splitPart of params.splits) {
          const splitRow = TransactionSplitEntitySchema.parse({
            id: generateUuidV7(),
            workspaceId: params.workspaceId,
            transactionId: tx.id,
            categoryId: splitPart.categoryId,
            amountMinor: splitPart.amountMinor,
            note: splitPart.note ?? null,
            updatedAt: nowIso,
            deletedAt: null,
            version: 1,
            updatedByDeviceId: deviceId,
          });
          db.insert(transactionSplitsTable).values(splitRow).run();
          appendOutboxSync(
            params.workspaceId,
            'transaction_splits',
            splitRow.id,
            'upsert',
            splitRow,
            nowIso,
          );
        }
      }

      recomputeAndPersistWalletBalance(params.workspaceId, params.walletId);
      if (params.counterpartyWalletId) {
        recomputeAndPersistWalletBalance(params.workspaceId, params.counterpartyWalletId);
      }
    };

    if (params.transactional === false) {
      persist();
    } else {
      sqlite.withTransactionSync(persist);
    }

    return tx;
  },

  listTransactionSplits(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(transactionSplitsTable)
      .where(
        and(
          eq(transactionSplitsTable.workspaceId, workspaceId),
          isNull(transactionSplitsTable.deletedAt),
        ),
      )
      .all();
  },

  softDeleteTransactionWithOutbox(params: {
    workspaceId: string;
    transactionId: string;
    deviceId?: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const existing = db
      .select()
      .from(transactionsTable)
      .where(
        and(
          eq(transactionsTable.id, params.transactionId),
          eq(transactionsTable.workspaceId, params.workspaceId),
        ),
      )
      .get();
    if (!existing) return;

    const updated = {
      ...existing,
      deletedAt: nowIso,
      updatedAt: nowIso,
      version: existing.version + 1,
      updatedByDeviceId: params.deviceId ?? 'mobile-local',
    };

    sqlite.withTransactionSync(() => {
      db.update(transactionsTable)
        .set({
          deletedAt: nowIso,
          updatedAt: nowIso,
          version: updated.version,
          updatedByDeviceId: updated.updatedByDeviceId,
        })
        .where(eq(transactionsTable.id, existing.id))
        .run();

      appendOutboxSync(
        params.workspaceId,
        'transactions',
        existing.id,
        'soft_delete',
        updated,
        nowIso,
      );

      recomputeAndPersistWalletBalance(params.workspaceId, existing.walletId);
      if (existing.counterpartyWalletId) {
        recomputeAndPersistWalletBalance(params.workspaceId, existing.counterpartyWalletId);
      }
    });
  },

  reconcileWalletBalanceWithOutbox(params: {
    workspaceId: string;
    walletId: string;
    actualPhysicalBalanceMinor: number;
    createdBy: string;
    deviceId?: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const wallet = db
      .select()
      .from(walletsTable)
      .where(
        and(eq(walletsTable.id, params.walletId), eq(walletsTable.workspaceId, params.workspaceId)),
      )
      .get();
    if (!wallet) {
      throw new Error('Wallet not found for reconciliation');
    }

    const delta = computeReconciliationDelta(
      wallet.cachedBalanceMinor,
      params.actualPhysicalBalanceMinor,
    );
    if (delta.adjustmentAmountMinor === 0) {
      return null;
    }

    const nowIso = new Date().toISOString();
    const tx = TransactionEntitySchema.parse({
      id: generateUuidV7(),
      workspaceId: params.workspaceId,
      walletId: params.walletId,
      counterpartyWalletId: null,
      categoryId: null,
      type: 'adjustment',
      amountMinor: delta.adjustmentAmountMinor,
      currencyCode: wallet.currencyCode,
      fxRateToBase: 1,
      baseAmountMinor: delta.adjustmentAmountMinor,
      feeMinor: 0,
      adjustmentDirection: delta.direction,
      splitBillAdvanceMinor: 0,
      occurredAt: nowIso,
      merchantName: 'Balance Adjustment',
      note: 'Quick balance reconciliation',
      source: 'reconcile',
      dedupeHash: null,
      transferGroupId: null,
      recurringRuleId: null,
      installmentGroupId: null,
      installmentIndex: null,
      installmentTotal: null,
      isSplitParent: false,
      createdBy: params.createdBy,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: params.deviceId ?? 'mobile-local',
    });

    sqlite.withTransactionSync(() => {
      db.insert(transactionsTable).values(tx).run();
      appendOutboxSync(params.workspaceId, 'transactions', tx.id, 'upsert', tx, nowIso);
      recomputeAndPersistWalletBalance(params.workspaceId, params.walletId);
    });

    return tx;
  },

  recordSplitBillWithOutbox(params: {
    workspaceId: string;
    walletId: string;
    categoryId: string | null;
    totalBillMinor: number;
    mode: SplitBillMode;
    participants: readonly SplitBillParticipantInput[];
    merchantName?: string | null;
    note?: string | null;
    createdBy: string;
    deviceId?: string;
  }) {
    const plan = buildSplitBillPlan({
      totalBillMinor: params.totalBillMinor,
      mode: params.mode,
      participants: params.participants,
    });
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const deviceId = params.deviceId ?? 'mobile-local';

    const tx = TransactionEntitySchema.parse({
      id: generateUuidV7(),
      workspaceId: params.workspaceId,
      walletId: params.walletId,
      counterpartyWalletId: null,
      categoryId: params.categoryId,
      type: 'expense',
      amountMinor: plan.payerExpenseMinor,
      currencyCode: 'IDR',
      fxRateToBase: 1,
      baseAmountMinor: plan.payerExpenseMinor,
      feeMinor: 0,
      adjustmentDirection: null,
      splitBillAdvanceMinor: plan.advanceMinor,
      occurredAt: nowIso,
      merchantName: params.merchantName ?? 'Split Bill',
      note: params.note ?? null,
      source: 'manual',
      dedupeHash: null,
      transferGroupId: null,
      recurringRuleId: null,
      installmentGroupId: null,
      installmentIndex: null,
      installmentTotal: null,
      isSplitParent: false,
      createdBy: params.createdBy,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: deviceId,
    });

    const receivables = plan.receivables.map((item) =>
      DebtReceivableEntitySchema.parse({
        id: generateUuidV7(),
        workspaceId: params.workspaceId,
        kind: 'receivable',
        personName: item.personName,
        principalMinor: item.amountMinor,
        remainingMinor: item.amountMinor,
        dueDate: null,
        sourceTransactionId: tx.id,
        note: params.merchantName ?? 'Split Bill share',
        isSettled: false,
        updatedAt: nowIso,
        deletedAt: null,
        version: 1,
        updatedByDeviceId: deviceId,
      }),
    );

    sqlite.withTransactionSync(() => {
      db.insert(transactionsTable).values(tx).run();
      appendOutboxSync(params.workspaceId, 'transactions', tx.id, 'upsert', tx, nowIso);

      for (const rec of receivables) {
        db.insert(debtsReceivablesTable).values(rec).run();
        appendOutboxSync(params.workspaceId, 'debts_receivables', rec.id, 'upsert', rec, nowIso);
      }

      recomputeAndPersistWalletBalance(params.workspaceId, params.walletId);
    });

    return { transaction: tx, receivables };
  },

  mergeTransferPairWithOutbox(params: {
    workspaceId: string;
    outflowTxId: string;
    inflowTxId: string;
    sourceWalletId: string;
    targetWalletId: string;
    transferAmountMinor: number;
    impliedFeeMinor: number;
    deviceId?: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const deviceId = params.deviceId ?? 'mobile-local';
    const transferGroupId = generateUuidV7();

    const outflow = db
      .select()
      .from(transactionsTable)
      .where(eq(transactionsTable.id, params.outflowTxId))
      .get();
    const inflow = db
      .select()
      .from(transactionsTable)
      .where(eq(transactionsTable.id, params.inflowTxId))
      .get();
    if (!outflow || !inflow) return;

    sqlite.withTransactionSync(() => {
      const updatedOutflow = {
        ...outflow,
        type: 'transfer',
        counterpartyWalletId: params.targetWalletId,
        amountMinor: params.transferAmountMinor,
        baseAmountMinor: params.transferAmountMinor,
        feeMinor: params.impliedFeeMinor,
        categoryId: null,
        transferGroupId,
        updatedAt: nowIso,
        version: outflow.version + 1,
        updatedByDeviceId: deviceId,
      };
      db.update(transactionsTable)
        .set(updatedOutflow)
        .where(eq(transactionsTable.id, outflow.id))
        .run();
      appendOutboxSync(
        params.workspaceId,
        'transactions',
        outflow.id,
        'upsert',
        updatedOutflow,
        nowIso,
      );

      const deletedInflow = {
        ...inflow,
        deletedAt: nowIso,
        updatedAt: nowIso,
        version: inflow.version + 1,
        updatedByDeviceId: deviceId,
      };
      db.update(transactionsTable)
        .set({
          deletedAt: nowIso,
          updatedAt: nowIso,
          version: deletedInflow.version,
          updatedByDeviceId: deviceId,
        })
        .where(eq(transactionsTable.id, inflow.id))
        .run();
      appendOutboxSync(
        params.workspaceId,
        'transactions',
        inflow.id,
        'soft_delete',
        deletedInflow,
        nowIso,
      );

      recomputeAndPersistWalletBalance(params.workspaceId, params.sourceWalletId);
      recomputeAndPersistWalletBalance(params.workspaceId, params.targetWalletId);
    });
  },

  listBudgets(workspaceId: string, cycleKey: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(budgetsTable)
      .where(
        and(
          eq(budgetsTable.workspaceId, workspaceId),
          eq(budgetsTable.cycleKey, cycleKey),
          isNull(budgetsTable.deletedAt),
        ),
      )
      .all();
  },

  upsertBudgetWithOutbox(params: {
    workspaceId: string;
    categoryId: string | null;
    cycleKey: string;
    limitMinor: number;
    alertThresholdPct?: number;
    deviceId?: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const existing = db
      .select()
      .from(budgetsTable)
      .where(
        and(
          eq(budgetsTable.workspaceId, params.workspaceId),
          eq(budgetsTable.cycleKey, params.cycleKey),
          isNull(budgetsTable.deletedAt),
        ),
      )
      .all()
      .find((b) => b.categoryId === params.categoryId);

    const record = BudgetEntitySchema.parse({
      id: existing?.id ?? generateUuidV7(),
      workspaceId: params.workspaceId,
      categoryId: params.categoryId,
      cycleKey: params.cycleKey,
      limitMinor: params.limitMinor,
      alertThresholdPct: params.alertThresholdPct ?? 80,
      updatedAt: nowIso,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      updatedByDeviceId: params.deviceId ?? 'mobile-local',
    });

    sqlite.withTransactionSync(() => {
      if (existing) {
        db.update(budgetsTable).set(record).where(eq(budgetsTable.id, record.id)).run();
      } else {
        db.insert(budgetsTable).values(record).run();
      }
      appendOutboxSync(params.workspaceId, 'budgets', record.id, 'upsert', record, nowIso);
    });

    return record;
  },

  listAutoCategoryRules(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(autoCategoryRulesTable)
      .where(
        and(
          eq(autoCategoryRulesTable.workspaceId, workspaceId),
          isNull(autoCategoryRulesTable.deletedAt),
        ),
      )
      .all()
      .map((row) => ({
        ...row,
        matchType: row.matchType as 'contains' | 'regex',
      }));
  },

  upsertAutoCategoryRuleWithOutbox(params: {
    workspaceId: string;
    pattern: string;
    matchType: 'contains' | 'regex';
    categoryId: string;
    priority?: number;
    deviceId?: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const rule = AutoCategoryRuleEntitySchema.parse({
      id: generateUuidV7(),
      workspaceId: params.workspaceId,
      pattern: params.pattern,
      matchType: params.matchType,
      categoryId: params.categoryId,
      priority: params.priority ?? 100,
      hitCount: 0,
      isEnabled: true,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: params.deviceId ?? 'mobile-local',
    });

    sqlite.withTransactionSync(() => {
      db.insert(autoCategoryRulesTable).values(rule).run();
      appendOutboxSync(params.workspaceId, 'auto_category_rules', rule.id, 'upsert', rule, nowIso);
    });

    return rule;
  },

  countPendingOutbox(workspaceId?: string): number {
    const db = getMobileDb();
    const rows = workspaceId
      ? db.select().from(syncOutboxTable).where(eq(syncOutboxTable.workspaceId, workspaceId)).all()
      : db.select().from(syncOutboxTable).all();
    return rows.length;
  },

  recomputeWorkspaceWalletBalances(workspaceId: string) {
    const db = getMobileDb();
    const wallets = db
      .select()
      .from(walletsTable)
      .where(eq(walletsTable.workspaceId, workspaceId))
      .all();
    for (const w of wallets) {
      recomputeAndPersistWalletBalance(workspaceId, w.id);
    }
  },

  listWorkspaceMembers(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(workspaceMembersTable)
      .where(
        and(
          eq(workspaceMembersTable.workspaceId, workspaceId),
          isNull(workspaceMembersTable.deletedAt),
        ),
      )
      .all();
  },

  ensureCreatorMembership(workspaceId: string, userId: string) {
    const db = getMobileDb();
    const existing = db
      .select()
      .from(workspaceMembersTable)
      .where(
        and(
          eq(workspaceMembersTable.workspaceId, workspaceId),
          eq(workspaceMembersTable.userId, userId),
        ),
      )
      .get();
    if (existing) return existing;
    const nowIso = new Date().toISOString();
    const row = {
      id: generateUuidV7(),
      workspaceId,
      userId,
      role: 'owner',
      joinedAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };
    db.insert(workspaceMembersTable).values(row).run();
    return row;
  },

  removeMember(params: { workspaceId: string; memberId: string }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const member = db
      .select()
      .from(workspaceMembersTable)
      .where(eq(workspaceMembersTable.id, params.memberId))
      .get();
    if (!member) {
      return;
    }
    const updated = { ...member, deletedAt: nowIso, updatedAt: nowIso };
    sqlite.withTransactionSync(() => {
      db.update(workspaceMembersTable)
        .set({ deletedAt: nowIso, updatedAt: nowIso })
        .where(
          and(
            eq(workspaceMembersTable.id, params.memberId),
            eq(workspaceMembersTable.workspaceId, params.workspaceId),
          ),
        )
        .run();
      appendOutboxSync(
        params.workspaceId,
        'workspace_members',
        params.memberId,
        'upsert',
        updated,
        nowIso,
      );
    });
  },

  saveLocalInvite(params: {
    workspaceId: string;
    inviteCode: string;
    role: 'member';
    createdBy: string;
    expiresAt: string;
    maxUses?: number;
  }) {
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const row = {
      id: generateUuidV7(),
      workspaceId: params.workspaceId,
      inviteCode: params.inviteCode,
      role: params.role,
      createdBy: params.createdBy,
      expiresAt: params.expiresAt,
      maxUses: params.maxUses ?? 1,
      usedCount: 0,
      revokedAt: null,
      createdAt: nowIso,
    };
    db.insert(workspaceInvitesTable).values(row).run();
    return row;
  },

  listLocalInvites(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(workspaceInvitesTable)
      .where(eq(workspaceInvitesTable.workspaceId, workspaceId))
      .all();
  },

  revokeLocalInvite(inviteId: string) {
    const db = getMobileDb();
    db.update(workspaceInvitesTable)
      .set({ revokedAt: new Date().toISOString() })
      .where(eq(workspaceInvitesTable.id, inviteId))
      .run();
  },

  ensureBuiltinNotificationRules(workspaceId: string) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const existing = db
      .select()
      .from(notificationRulesTable)
      .where(eq(notificationRulesTable.workspaceId, workspaceId))
      .all();
    if (existing.length > 0) return;

    const nowIso = new Date().toISOString();
    sqlite.withTransactionSync(() => {
      for (const preset of BUILTIN_INDONESIAN_NOTIFICATION_RULES) {
        db.insert(notificationRulesTable)
          .values({
            id: `${workspaceId}:${preset.id}`,
            workspaceId,
            packageName: preset.packageName,
            providerName: preset.providerName,
            defaultWalletId: null,
            txType: preset.txType,
            amountRegex: preset.amountRegex,
            merchantRegex: preset.merchantRegex ?? null,
            includeKeywordsJson: JSON.stringify(preset.includeKeywords),
            excludeKeywordsJson: JSON.stringify(preset.excludeKeywords),
            isBuiltin: true,
            isEnabled: preset.isEnabled,
            updatedAt: nowIso,
            deletedAt: null,
            version: 1,
            updatedByDeviceId: 'mobile-local',
          })
          .run();
      }
    });
  },

  listNotificationRules(workspaceId: string): NotificationRuleSpec[] {
    this.ensureBuiltinNotificationRules(workspaceId);
    const db = getMobileDb();
    const rows = db
      .select()
      .from(notificationRulesTable)
      .where(
        and(
          eq(notificationRulesTable.workspaceId, workspaceId),
          isNull(notificationRulesTable.deletedAt),
        ),
      )
      .all();
    const builtinById = new Map(
      BUILTIN_INDONESIAN_NOTIFICATION_RULES.map((preset) => [
        `${workspaceId}:${preset.id}`,
        preset,
      ]),
    );
    return rows.map((row) => {
      const preset = row.isBuiltin ? builtinById.get(row.id) : undefined;
      const storedIncludes = JSON.parse(row.includeKeywordsJson) as string[];
      const storedExcludes = JSON.parse(row.excludeKeywordsJson) as string[];
      return {
        id: row.id,
        packageName: row.packageName,
        ...(preset?.packageAliases ? { packageAliases: preset.packageAliases } : {}),
        providerName: row.providerName,
        defaultWalletId: row.defaultWalletId,
        txType: row.txType as TxType,
        amountRegex: row.amountRegex,
        merchantRegex: row.merchantRegex,
        includeKeywords: preset
          ? Array.from(new Set([...storedIncludes, ...preset.includeKeywords]))
          : storedIncludes,
        excludeKeywords: preset
          ? Array.from(new Set([...storedExcludes, ...preset.excludeKeywords]))
          : storedExcludes,
        isBuiltin: row.isBuiltin,
        isEnabled: row.isEnabled,
        deletedAt: row.deletedAt,
      };
    });
  },

  setProviderNotificationPreferences(params: {
    workspaceId: string;
    providerName: string;
    defaultWalletId?: string | null;
    isEnabled?: boolean;
  }) {
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const matching = db
      .select()
      .from(notificationRulesTable)
      .where(
        and(
          eq(notificationRulesTable.workspaceId, params.workspaceId),
          eq(notificationRulesTable.providerName, params.providerName),
          isNull(notificationRulesTable.deletedAt),
        ),
      )
      .all();
    for (const row of matching) {
      db.update(notificationRulesTable)
        .set({
          defaultWalletId:
            params.defaultWalletId !== undefined ? params.defaultWalletId : row.defaultWalletId,
          isEnabled: params.isEnabled !== undefined ? params.isEnabled : row.isEnabled,
          updatedAt: nowIso,
          version: row.version + 1,
        })
        .where(eq(notificationRulesTable.id, row.id))
        .run();
    }
  },

  upsertNotificationRule(params: {
    id?: string;
    workspaceId: string;
    packageName: string;
    providerName: string;
    defaultWalletId: string | null;
    txType: TxType;
    amountRegex: string;
    merchantRegex: string | null;
    includeKeywords: readonly string[];
    excludeKeywords: readonly string[];
    isBuiltin?: boolean;
    isEnabled?: boolean;
  }) {
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const rowId = params.id ?? generateUuidV7();
    const existing = db
      .select()
      .from(notificationRulesTable)
      .where(eq(notificationRulesTable.id, rowId))
      .get();

    const record = {
      id: rowId,
      workspaceId: params.workspaceId,
      packageName: params.packageName.trim(),
      providerName: params.providerName.trim(),
      defaultWalletId: params.defaultWalletId,
      txType: params.txType,
      amountRegex: params.amountRegex.trim(),
      merchantRegex: params.merchantRegex?.trim() || null,
      includeKeywordsJson: JSON.stringify(params.includeKeywords),
      excludeKeywordsJson: JSON.stringify(params.excludeKeywords),
      isBuiltin: params.isBuiltin ?? false,
      isEnabled: params.isEnabled ?? true,
      updatedAt: nowIso,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      updatedByDeviceId: 'mobile-local',
    };

    if (existing) {
      db.update(notificationRulesTable)
        .set(record)
        .where(eq(notificationRulesTable.id, rowId))
        .run();
    } else {
      db.insert(notificationRulesTable).values(record).run();
    }
    return record;
  },

  setNotificationRuleWalletAndState(params: {
    ruleId: string;
    defaultWalletId?: string | null;
    isEnabled?: boolean;
  }) {
    const db = getMobileDb();
    const existing = db
      .select()
      .from(notificationRulesTable)
      .where(eq(notificationRulesTable.id, params.ruleId))
      .get();
    if (!existing) return;

    db.update(notificationRulesTable)
      .set({
        defaultWalletId:
          params.defaultWalletId !== undefined ? params.defaultWalletId : existing.defaultWalletId,
        isEnabled: params.isEnabled !== undefined ? params.isEnabled : existing.isEnabled,
        updatedAt: new Date().toISOString(),
        version: existing.version + 1,
      })
      .where(eq(notificationRulesTable.id, params.ruleId))
      .run();
  },

  findTransactionByDedupeHash(workspaceId: string, dedupeHash: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(transactionsTable)
      .where(
        and(
          eq(transactionsTable.workspaceId, workspaceId),
          eq(transactionsTable.dedupeHash, dedupeHash),
          isNull(transactionsTable.deletedAt),
        ),
      )
      .get();
  },

  savePendingNotificationDraft(params: {
    workspaceId: string;
    packageName: string;
    rawTitle: string;
    rawBody: string;
    parsedType: TxType;
    parsedAmountMinor: number;
    parsedMerchant: string | null;
    matchedWalletId: string | null;
    suggestedCategoryId: string | null;
    dedupeHash: string;
    receivedAt: string;
  }) {
    const db = getMobileDb();
    const existingDraft = db
      .select()
      .from(notificationDraftsTable)
      .where(eq(notificationDraftsTable.dedupeHash, params.dedupeHash))
      .get();
    if (existingDraft) {
      return null;
    }

    const existingTx = this.findTransactionByDedupeHash(params.workspaceId, params.dedupeHash);
    if (existingTx) {
      return null;
    }

    const row = {
      id: generateUuidV7(),
      workspaceId: params.workspaceId,
      packageName: params.packageName,
      rawTitle: params.rawTitle,
      rawBody: params.rawBody,
      parsedType: params.parsedType,
      parsedAmountMinor: params.parsedAmountMinor,
      parsedMerchant: params.parsedMerchant,
      matchedWalletId: params.matchedWalletId,
      suggestedCategoryId: params.suggestedCategoryId,
      dedupeHash: params.dedupeHash,
      status: 'pending',
      receivedAt: params.receivedAt,
    };
    db.insert(notificationDraftsTable).values(row).run();
    return row;
  },

  listNotificationAppSettings(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(notificationAppSettingsTable)
      .where(eq(notificationAppSettingsTable.workspaceId, workspaceId))
      .all();
  },

  setNotificationAppEnabled(params: {
    workspaceId: string;
    packageName: string;
    appLabel: string | null;
    isEnabled: boolean;
    kind?: string;
  }) {
    const db = getMobileDb();
    const existing = db
      .select()
      .from(notificationAppSettingsTable)
      .where(
        and(
          eq(notificationAppSettingsTable.workspaceId, params.workspaceId),
          eq(notificationAppSettingsTable.packageName, params.packageName),
        ),
      )
      .get();
    const record = {
      id: existing?.id ?? generateUuidV7(),
      workspaceId: params.workspaceId,
      packageName: params.packageName,
      appLabel: params.appLabel,
      kind: params.kind ?? existing?.kind ?? 'other',
      isEnabled: params.isEnabled,
      updatedAt: new Date().toISOString(),
    };
    if (existing) {
      db.update(notificationAppSettingsTable)
        .set(record)
        .where(eq(notificationAppSettingsTable.id, existing.id))
        .run();
    } else {
      db.insert(notificationAppSettingsTable).values(record).run();
    }
    return record;
  },

  getMonthlyEvaluationNote(workspaceId: string, monthKey: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(monthlyEvaluationNotesTable)
      .where(
        and(
          eq(monthlyEvaluationNotesTable.workspaceId, workspaceId),
          eq(monthlyEvaluationNotesTable.monthKey, monthKey),
        ),
      )
      .get();
  },

  saveMonthlyEvaluationNote(params: { workspaceId: string; monthKey: string; note: string }) {
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const existing = this.getMonthlyEvaluationNote(params.workspaceId, params.monthKey);
    const record = {
      id: existing?.id ?? generateUuidV7(),
      workspaceId: params.workspaceId,
      monthKey: params.monthKey,
      note: params.note,
      updatedAt: nowIso,
    };
    if (existing) {
      db.update(monthlyEvaluationNotesTable)
        .set(record)
        .where(eq(monthlyEvaluationNotesTable.id, existing.id))
        .run();
    } else {
      db.insert(monthlyEvaluationNotesTable).values(record).run();
    }
    return record;
  },

  saveRawNotificationDraft(params: {
    workspaceId: string;
    packageName: string;
    appLabel: string | null;
    title: string;
    body: string;
    dedupeHash: string;
    receivedAt: string;
  }) {
    const db = getMobileDb();
    const existing = db
      .select()
      .from(notificationRawDraftsTable)
      .where(
        and(
          eq(notificationRawDraftsTable.workspaceId, params.workspaceId),
          eq(notificationRawDraftsTable.dedupeHash, params.dedupeHash),
        ),
      )
      .get();
    if (existing) return null;
    const row = {
      id: generateUuidV7(),
      workspaceId: params.workspaceId,
      packageName: params.packageName,
      appLabel: params.appLabel,
      title: params.title,
      body: params.body,
      dedupeHash: params.dedupeHash,
      status: 'pending',
      receivedAt: params.receivedAt,
    };
    db.insert(notificationRawDraftsTable).values(row).run();
    const cutoff = new Date(Date.now() - 7 * 86_400_000).toISOString();
    db.delete(notificationRawDraftsTable)
      .where(lt(notificationRawDraftsTable.receivedAt, cutoff))
      .run();
    return row;
  },

  listPendingRawNotificationDrafts(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(notificationRawDraftsTable)
      .where(
        and(
          eq(notificationRawDraftsTable.workspaceId, workspaceId),
          eq(notificationRawDraftsTable.status, 'pending'),
        ),
      )
      .orderBy(desc(notificationRawDraftsTable.receivedAt))
      .all();
  },

  dismissRawNotificationDraft(draftId: string) {
    const db = getMobileDb();
    db.update(notificationRawDraftsTable)
      .set({ status: 'dismissed' })
      .where(eq(notificationRawDraftsTable.id, draftId))
      .run();
  },

  listPendingNotificationDrafts(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(notificationDraftsTable)
      .where(
        and(
          eq(notificationDraftsTable.workspaceId, workspaceId),
          eq(notificationDraftsTable.status, 'pending'),
        ),
      )
      .orderBy(desc(notificationDraftsTable.receivedAt))
      .all();
  },

  approveNotificationDraft(params: {
    draftId: string;
    walletId: string;
    categoryId: string | null;
    createdBy: string;
  }) {
    const db = getMobileDb();
    const draft = db
      .select()
      .from(notificationDraftsTable)
      .where(eq(notificationDraftsTable.id, params.draftId))
      .get();
    if (!draft) return null;

    // A retry (or a second notification for the same event) must not add a
    // duplicate row: the dedupe hash already ties the draft to its transaction.
    const duplicate = db
      .select()
      .from(transactionsTable)
      .where(
        and(
          eq(transactionsTable.workspaceId, draft.workspaceId),
          eq(transactionsTable.dedupeHash, draft.dedupeHash),
          isNull(transactionsTable.deletedAt),
        ),
      )
      .get();
    if (duplicate) {
      db.update(notificationDraftsTable)
        .set({ status: 'approved', rawTitle: '', rawBody: '' })
        .where(eq(notificationDraftsTable.id, params.draftId))
        .run();
      return null;
    }

    let tx: TransactionEntity | null = null;
    getMobileSqlite().withTransactionSync(() => {
      tx = this.recordTransactionWithOutbox({
        workspaceId: draft.workspaceId,
        walletId: params.walletId,
        categoryId: params.categoryId ?? draft.suggestedCategoryId,
        type: draft.parsedType as TxType,
        amountMinor: draft.parsedAmountMinor,
        occurredAt: draft.receivedAt,
        merchantName: draft.parsedMerchant,
        source: 'notification_draft',
        dedupeHash: draft.dedupeHash,
        createdBy: params.createdBy,
        transactional: false,
      });

      // Privacy rule: purge raw notification payload text once draft is promoted.
      db.update(notificationDraftsTable)
        .set({
          status: 'approved',
          rawTitle: '',
          rawBody: '',
        })
        .where(eq(notificationDraftsTable.id, params.draftId))
        .run();
    });

    return tx;
  },

  dismissNotificationDraft(draftId: string) {
    const db = getMobileDb();
    db.update(notificationDraftsTable)
      .set({
        status: 'dismissed',
        rawTitle: '',
        rawBody: '',
      })
      .where(eq(notificationDraftsTable.id, draftId))
      .run();
  },

  undoAutoSavedTransaction(workspaceId: string, transactionId: string) {
    this.softDeleteTransactionWithOutbox({ workspaceId, transactionId });
  },

  listHoldings(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(investmentHoldingsTable)
      .where(
        and(
          eq(investmentHoldingsTable.workspaceId, workspaceId),
          isNull(investmentHoldingsTable.deletedAt),
        ),
      )
      .all()
      .map((h) => ({ ...h, assetClass: h.assetClass as AssetClass }));
  },

  upsertHoldingWithOutbox(params: {
    id?: string;
    workspaceId: string;
    walletId: string;
    assetClass: AssetClass;
    symbol: string;
    displayName: string;
    quantity: number;
    avgBuyPriceMinor: number;
    manualPriceMinor?: number | null;
    currencyCode?: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const rowId = params.id ?? generateUuidV7();
    const existing = db
      .select()
      .from(investmentHoldingsTable)
      .where(eq(investmentHoldingsTable.id, rowId))
      .get();
    const record = {
      id: rowId,
      workspaceId: params.workspaceId,
      walletId: params.walletId,
      assetClass: params.assetClass,
      symbol: params.symbol.trim().toUpperCase(),
      displayName: params.displayName.trim(),
      quantity: params.quantity,
      avgBuyPriceMinor: params.avgBuyPriceMinor,
      manualPriceMinor:
        params.manualPriceMinor !== undefined
          ? params.manualPriceMinor
          : (existing?.manualPriceMinor ?? null),
      currencyCode: params.currencyCode ?? 'IDR',
      updatedAt: nowIso,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      updatedByDeviceId: 'mobile-local',
    };
    sqlite.withTransactionSync(() => {
      if (existing) {
        db.update(investmentHoldingsTable)
          .set(record)
          .where(eq(investmentHoldingsTable.id, rowId))
          .run();
      } else {
        db.insert(investmentHoldingsTable).values(record).run();
      }
      appendOutboxSync(params.workspaceId, 'investment_holdings', rowId, 'upsert', record, nowIso);
    });
    return record;
  },

  listEmoneyTerminals(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(emoneyTerminalsTable)
      .where(
        and(
          eq(emoneyTerminalsTable.workspaceId, workspaceId),
          isNull(emoneyTerminalsTable.deletedAt),
        ),
      )
      .all();
  },

  upsertEmoneyTerminalWithOutbox(params: {
    workspaceId: string;
    terminalId: string;
    label: string;
    categoryId?: string | null;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const existing = db
      .select()
      .from(emoneyTerminalsTable)
      .where(
        and(
          eq(emoneyTerminalsTable.workspaceId, params.workspaceId),
          eq(emoneyTerminalsTable.terminalId, params.terminalId),
        ),
      )
      .get();
    const rowId = existing?.id ?? generateUuidV7();
    const record = {
      id: rowId,
      workspaceId: params.workspaceId,
      terminalId: params.terminalId,
      label: params.label,
      categoryId: params.categoryId ?? existing?.categoryId ?? null,
      lastSeenAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      updatedByDeviceId: 'mobile-local',
    };
    sqlite.withTransactionSync(() => {
      if (existing) {
        db.update(emoneyTerminalsTable).set(record).where(eq(emoneyTerminalsTable.id, rowId)).run();
      } else {
        db.insert(emoneyTerminalsTable).values(record).run();
      }
      appendOutboxSync(params.workspaceId, 'emoney_terminals', rowId, 'upsert', record, nowIso);
    });
    return record;
  },

  listDuplicateDismissals(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(duplicateDismissalsTable)
      .where(
        and(
          eq(duplicateDismissalsTable.workspaceId, workspaceId),
          isNull(duplicateDismissalsTable.deletedAt),
        ),
      )
      .all();
  },

  dismissDuplicateWithOutbox(params: {
    workspaceId: string;
    signature: string;
    transactionId?: string | null;
    dismissedBy: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const existing = db
      .select()
      .from(duplicateDismissalsTable)
      .where(
        and(
          eq(duplicateDismissalsTable.workspaceId, params.workspaceId),
          eq(duplicateDismissalsTable.signature, params.signature),
        ),
      )
      .get();
    if (existing) {
      return existing;
    }
    const nowIso = new Date().toISOString();
    const rowId = generateUuidV7();
    const record = {
      id: rowId,
      workspaceId: params.workspaceId,
      signature: params.signature,
      kind: 'pair',
      transactionId: params.transactionId ?? null,
      dismissedBy: params.dismissedBy,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: 'mobile-local',
    };
    sqlite.withTransactionSync(() => {
      db.insert(duplicateDismissalsTable).values(record).run();
      appendOutboxSync(params.workspaceId, 'duplicate_dismissals', rowId, 'upsert', record, nowIso);
    });
    return record;
  },

  listCardStatements(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(creditCardStatementsTable)
      .where(
        and(
          eq(creditCardStatementsTable.workspaceId, workspaceId),
          isNull(creditCardStatementsTable.deletedAt),
        ),
      )
      .all();
  },

  saveCardStatementWithOutbox(params: {
    workspaceId: string;
    walletId: string;
    cycleKey: string;
    statementMinor: number;
    minimumDueMinor: number;
    closeDate: string;
    dueDate: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const existing = db
      .select()
      .from(creditCardStatementsTable)
      .where(
        and(
          eq(creditCardStatementsTable.walletId, params.walletId),
          eq(creditCardStatementsTable.cycleKey, params.cycleKey),
        ),
      )
      .get();
    const rowId = existing?.id ?? generateUuidV7();
    const record = {
      id: rowId,
      workspaceId: params.workspaceId,
      walletId: params.walletId,
      cycleKey: params.cycleKey,
      statementMinor: params.statementMinor,
      minimumDueMinor: params.minimumDueMinor,
      closeDate: params.closeDate,
      dueDate: params.dueDate,
      paidAt: existing?.paidAt ?? null,
      paymentTransactionId: existing?.paymentTransactionId ?? null,
      updatedAt: nowIso,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      updatedByDeviceId: 'mobile-local',
    };
    sqlite.withTransactionSync(() => {
      if (existing) {
        db.update(creditCardStatementsTable)
          .set(record)
          .where(eq(creditCardStatementsTable.id, rowId))
          .run();
      } else {
        db.insert(creditCardStatementsTable).values(record).run();
      }
      appendOutboxSync(
        params.workspaceId,
        'credit_card_statements',
        rowId,
        'upsert',
        record,
        nowIso,
      );
    });
    return record;
  },

  payCardStatementWithOutbox(params: {
    workspaceId: string;
    statementId: string;
    sourceWalletId: string;
    amountMinor: number;
    createdBy: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const statement = db
      .select()
      .from(creditCardStatementsTable)
      .where(eq(creditCardStatementsTable.id, params.statementId))
      .get();
    if (!statement) {
      throw new Error('Statement not found');
    }
    if (statement.paidAt) {
      return { statementId: statement.id, transactionId: statement.paymentTransactionId ?? '' };
    }
    const dedupeHash = `card-statement-payment:${statement.id}`;
    const existingPayment = db
      .select()
      .from(transactionsTable)
      .where(
        and(
          eq(transactionsTable.workspaceId, params.workspaceId),
          eq(transactionsTable.dedupeHash, dedupeHash),
          isNull(transactionsTable.deletedAt),
        ),
      )
      .get();
    const tx =
      existingPayment ??
      this.recordTransactionWithOutbox({
        workspaceId: params.workspaceId,
        walletId: params.sourceWalletId,
        counterpartyWalletId: statement.walletId,
        type: 'transfer',
        amountMinor: params.amountMinor,
        note: `Card statement ${statement.cycleKey}`,
        dedupeHash,
        createdBy: params.createdBy,
      });

    // Re-read to stay idempotent if a previous attempt wrote the payment but
    // crashed before marking the statement paid.
    const latest = db
      .select()
      .from(creditCardStatementsTable)
      .where(eq(creditCardStatementsTable.id, statement.id))
      .get();
    if (latest?.paidAt) {
      return {
        statementId: latest.id,
        transactionId: latest.paymentTransactionId ?? tx.id,
      };
    }

    const nowIso = new Date().toISOString();
    const nextVersion = (latest?.version ?? statement.version) + 1;
    const paidRecord = {
      ...(latest ?? statement),
      paidAt: nowIso,
      paymentTransactionId: tx.id,
      updatedAt: nowIso,
      version: nextVersion,
    };
    sqlite.withTransactionSync(() => {
      db.update(creditCardStatementsTable)
        .set(paidRecord)
        .where(eq(creditCardStatementsTable.id, statement.id))
        .run();
      appendOutboxSync(
        params.workspaceId,
        'credit_card_statements',
        statement.id,
        'upsert',
        paidRecord,
        nowIso,
      );
    });
    return { statementId: statement.id, transactionId: tx.id };
  },

  listCoupleLoans(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(coupleLoansTable)
      .where(and(eq(coupleLoansTable.workspaceId, workspaceId), isNull(coupleLoansTable.deletedAt)))
      .all();
  },

  listCoupleLoanPayments(loanId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(coupleLoanPaymentsTable)
      .where(
        and(eq(coupleLoanPaymentsTable.loanId, loanId), isNull(coupleLoanPaymentsTable.deletedAt)),
      )
      .all();
  },

  upsertCoupleLoanWithOutbox(params: {
    id?: string;
    workspaceId: string;
    lenderUserId: string;
    borrowerUserId: string;
    principalMinor: number;
    remainingMinor: number;
    dueDate?: string | null;
    note?: string | null;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const rowId = params.id ?? generateUuidV7();
    const existing = db.select().from(coupleLoansTable).where(eq(coupleLoansTable.id, rowId)).get();
    const record = {
      id: rowId,
      workspaceId: params.workspaceId,
      lenderUserId: params.lenderUserId,
      borrowerUserId: params.borrowerUserId,
      principalMinor: params.principalMinor,
      remainingMinor: params.remainingMinor,
      dueDate: params.dueDate ?? null,
      note: params.note ?? null,
      status: params.remainingMinor === 0 ? 'settled' : 'open',
      updatedAt: nowIso,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      updatedByDeviceId: 'mobile-local',
    };
    sqlite.withTransactionSync(() => {
      if (existing) {
        db.update(coupleLoansTable).set(record).where(eq(coupleLoansTable.id, rowId)).run();
      } else {
        db.insert(coupleLoansTable).values(record).run();
      }
      appendOutboxSync(params.workspaceId, 'couple_loans', rowId, 'upsert', record, nowIso);
    });
    return record;
  },

  recordCoupleLoanPaymentWithOutbox(params: {
    workspaceId: string;
    loanId: string;
    amountMinor: number;
    paidAt?: string;
    transactionId?: string | null;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const loan = db
      .select()
      .from(coupleLoansTable)
      .where(eq(coupleLoansTable.id, params.loanId))
      .get();
    if (!loan) {
      throw new Error('Couple loan not found');
    }
    const paymentMinor = Math.min(params.amountMinor, loan.remainingMinor);
    if (paymentMinor <= 0) {
      throw new Error('Payment must be positive');
    }
    const updated = applyLoanPayment(
      {
        id: loan.id,
        workspaceId: loan.workspaceId,
        lenderUserId: loan.lenderUserId,
        borrowerUserId: loan.borrowerUserId,
        principalMinor: loan.principalMinor,
        remainingMinor: loan.remainingMinor,
        dueDate: loan.dueDate,
        note: loan.note,
        status: loan.status as 'open' | 'settled',
      },
      paymentMinor,
    );
    const paymentId = generateUuidV7();
    const payment = {
      id: paymentId,
      workspaceId: params.workspaceId,
      loanId: params.loanId,
      amountMinor: paymentMinor,
      paidAt: params.paidAt ?? nowIso,
      transactionId: params.transactionId ?? null,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: 'mobile-local',
    };
    const loanRecord = {
      ...loan,
      remainingMinor: updated.remainingMinor,
      status: updated.status,
      updatedAt: nowIso,
      version: loan.version + 1,
    };
    sqlite.withTransactionSync(() => {
      db.update(coupleLoansTable)
        .set({
          remainingMinor: updated.remainingMinor,
          status: updated.status,
          updatedAt: nowIso,
          version: loan.version + 1,
        })
        .where(eq(coupleLoansTable.id, params.loanId))
        .run();
      db.insert(coupleLoanPaymentsTable).values(payment).run();
      appendOutboxSync(
        params.workspaceId,
        'couple_loans',
        params.loanId,
        'upsert',
        loanRecord,
        nowIso,
      );
      appendOutboxSync(
        params.workspaceId,
        'couple_loan_payments',
        paymentId,
        'upsert',
        payment,
        nowIso,
      );
    });
    return { loan: loanRecord, payment };
  },

  listGoals(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(goalsTable)
      .where(and(eq(goalsTable.workspaceId, workspaceId), isNull(goalsTable.deletedAt)))
      .all();
  },

  upsertGoalWithOutbox(params: {
    id?: string;
    workspaceId: string;
    linkedWalletId?: string | null;
    name: string;
    targetMinor: number;
    savedMinor: number;
    targetDate?: string | null;
    isEmergencyFund?: boolean;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const rowId = params.id ?? generateUuidV7();
    const existing = db.select().from(goalsTable).where(eq(goalsTable.id, rowId)).get();
    const record = {
      id: rowId,
      workspaceId: params.workspaceId,
      linkedWalletId: params.linkedWalletId ?? null,
      name: params.name.trim(),
      targetMinor: params.targetMinor,
      savedMinor: params.savedMinor,
      targetDate: params.targetDate ?? null,
      isEmergencyFund: params.isEmergencyFund ?? false,
      iconKey: params.isEmergencyFund ? 'shield' : 'target',
      updatedAt: nowIso,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      updatedByDeviceId: 'mobile-local',
    };
    sqlite.withTransactionSync(() => {
      if (existing) {
        db.update(goalsTable).set(record).where(eq(goalsTable.id, rowId)).run();
      } else {
        db.insert(goalsTable).values(record).run();
      }
      appendOutboxSync(params.workspaceId, 'goals', rowId, 'upsert', record, nowIso);
    });
    return record;
  },

  listBills(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(billsSubscriptionsTable)
      .where(
        and(
          eq(billsSubscriptionsTable.workspaceId, workspaceId),
          isNull(billsSubscriptionsTable.deletedAt),
        ),
      )
      .all()
      .map((b) => ({
        ...b,
        cadence: b.cadence as 'monthly' | 'quarterly' | 'yearly',
        remindDaysBefore: JSON.parse(b.remindDaysBeforeJson) as number[],
      }));
  },

  upsertBillWithOutbox(params: {
    id?: string;
    workspaceId: string;
    walletId?: string | null;
    name: string;
    provider?: string | null;
    amountMinor: number;
    billingDay: number;
    cadence?: 'monthly' | 'quarterly' | 'yearly';
    nextDueDate: string;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const rowId = params.id ?? generateUuidV7();
    const existing = db
      .select()
      .from(billsSubscriptionsTable)
      .where(eq(billsSubscriptionsTable.id, rowId))
      .get();
    const record = {
      id: rowId,
      workspaceId: params.workspaceId,
      walletId: params.walletId ?? null,
      categoryId: null,
      name: params.name.trim(),
      provider: params.provider?.trim() ?? null,
      amountMinor: params.amountMinor,
      previousAmountMinor: existing ? existing.amountMinor : null,
      billingDay: params.billingDay,
      cadence: params.cadence ?? 'monthly',
      remindDaysBeforeJson: '[3,1]',
      nextDueDate: params.nextDueDate,
      isActive: true,
      updatedAt: nowIso,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      updatedByDeviceId: 'mobile-local',
    };
    sqlite.withTransactionSync(() => {
      if (existing) {
        db.update(billsSubscriptionsTable)
          .set(record)
          .where(eq(billsSubscriptionsTable.id, rowId))
          .run();
      } else {
        db.insert(billsSubscriptionsTable).values(record).run();
      }
      appendOutboxSync(params.workspaceId, 'bills_subscriptions', rowId, 'upsert', record, nowIso);
    });
    return record;
  },

  listDebts(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(debtsReceivablesTable)
      .where(
        and(
          eq(debtsReceivablesTable.workspaceId, workspaceId),
          isNull(debtsReceivablesTable.deletedAt),
        ),
      )
      .all();
  },

  createDebtWithOutbox(params: {
    workspaceId: string;
    kind: 'debt' | 'receivable';
    personName: string;
    principalMinor: number;
    dueDate?: string | null;
    note?: string | null;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const record = DebtReceivableEntitySchema.parse({
      id: generateUuidV7(),
      workspaceId: params.workspaceId,
      kind: params.kind,
      personName: params.personName.trim(),
      principalMinor: params.principalMinor,
      remainingMinor: params.principalMinor,
      dueDate: params.dueDate ?? null,
      sourceTransactionId: null,
      note: params.note ?? null,
      isSettled: false,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: 'mobile-local',
    });
    sqlite.withTransactionSync(() => {
      db.insert(debtsReceivablesTable).values(record).run();
      appendOutboxSync(
        params.workspaceId,
        'debts_receivables',
        record.id,
        'upsert',
        record,
        nowIso,
      );
    });
    return record;
  },

  recordPartialDebtRepaymentWithOutbox(params: {
    workspaceId: string;
    debtId: string;
    walletId: string;
    amountMinor: number;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const debt = db
      .select()
      .from(debtsReceivablesTable)
      .where(eq(debtsReceivablesTable.id, params.debtId))
      .get();
    if (!debt) return null;

    const nowIso = new Date().toISOString();
    const paidMinor = Math.min(params.amountMinor, debt.remainingMinor);
    if (paidMinor <= 0) return null;

    const nextRemaining = debt.remainingMinor - paidMinor;
    const payment = {
      id: generateUuidV7(),
      workspaceId: params.workspaceId,
      debtId: debt.id,
      walletId: params.walletId,
      transactionId: null,
      amountMinor: paidMinor,
      paidAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
      version: 1,
      updatedByDeviceId: 'mobile-local',
    };
    const updatedDebt = {
      ...debt,
      remainingMinor: nextRemaining,
      isSettled: nextRemaining === 0,
      updatedAt: nowIso,
      version: debt.version + 1,
      updatedByDeviceId: 'mobile-local',
    };

    sqlite.withTransactionSync(() => {
      db.insert(debtPaymentsTable).values(payment).run();
      db.update(debtsReceivablesTable)
        .set(updatedDebt)
        .where(eq(debtsReceivablesTable.id, debt.id))
        .run();
      appendOutboxSync(params.workspaceId, 'debt_payments', payment.id, 'upsert', payment, nowIso);
      appendOutboxSync(
        params.workspaceId,
        'debts_receivables',
        updatedDebt.id,
        'upsert',
        updatedDebt,
        nowIso,
      );
      recomputeAndPersistWalletBalance(params.workspaceId, params.walletId);
    });
    return updatedDebt;
  },

  listAllocationPockets(workspaceId: string) {
    const db = getMobileDb();
    return db
      .select()
      .from(allocationPocketsTable)
      .where(
        and(
          eq(allocationPocketsTable.workspaceId, workspaceId),
          isNull(allocationPocketsTable.deletedAt),
        ),
      )
      .all()
      .map((p) => ({
        ...p,
        kind: p.kind as 'zakat' | 'charity' | 'tax' | 'custom',
      }));
  },

  upsertAllocationPocketWithOutbox(params: {
    id?: string;
    workspaceId: string;
    kind: 'zakat' | 'charity' | 'tax' | 'custom';
    name: string;
    percentageBps: number;
    accumulatedMinor?: number;
    autoAllocateOnIncome?: boolean;
  }) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    const nowIso = new Date().toISOString();
    const rowId = params.id ?? generateUuidV7();
    const existing = db
      .select()
      .from(allocationPocketsTable)
      .where(eq(allocationPocketsTable.id, rowId))
      .get();
    const record = {
      id: rowId,
      workspaceId: params.workspaceId,
      kind: params.kind,
      name: params.name.trim(),
      percentageBps: params.percentageBps,
      accumulatedMinor: params.accumulatedMinor ?? existing?.accumulatedMinor ?? 0,
      autoAllocateOnIncome: params.autoAllocateOnIncome ?? true,
      isActive: true,
      updatedAt: nowIso,
      deletedAt: null,
      version: (existing?.version ?? 0) + 1,
      updatedByDeviceId: 'mobile-local',
    };
    sqlite.withTransactionSync(() => {
      if (existing) {
        db.update(allocationPocketsTable)
          .set(record)
          .where(eq(allocationPocketsTable.id, rowId))
          .run();
      } else {
        db.insert(allocationPocketsTable).values(record).run();
      }
      appendOutboxSync(params.workspaceId, 'allocation_pockets', rowId, 'upsert', record, nowIso);
    });
    return record;
  },

  listMarketRates(): Record<string, number> {
    const db = getMobileDb();
    const rows = db.select().from(marketRatesTable).all();
    const out: Record<string, number> = {};
    for (const row of rows) {
      out[row.symbol] = row.rate;
    }
    return out;
  },

  getLatestMarketRateFetchedAt(): string | null {
    const db = getMobileDb();
    const rows = db.select().from(marketRatesTable).all();
    let latest: string | null = null;
    for (const row of rows) {
      if (!latest || row.fetchedAt > latest) {
        latest = row.fetchedAt;
      }
    }
    return latest;
  },

  saveMarketRates(
    rates: ReadonlyArray<{ symbol: string; rate: number; source: string; fetchedAt: string }>,
  ) {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    sqlite.withTransactionSync(() => {
      for (const r of rates) {
        const existing = db
          .select()
          .from(marketRatesTable)
          .where(eq(marketRatesTable.symbol, r.symbol))
          .get();
        if (existing) {
          db.update(marketRatesTable)
            .set({ rate: r.rate, source: r.source, fetchedAt: r.fetchedAt })
            .where(eq(marketRatesTable.symbol, r.symbol))
            .run();
        } else {
          db.insert(marketRatesTable).values(r).run();
        }
      }
    });
  },

  getOrInitGamificationStats(workspaceId: string, userId: string) {
    const db = getMobileDb();
    const statId = `${workspaceId}:${userId}`;
    const existing = db
      .select()
      .from(gamificationStatsTable)
      .where(eq(gamificationStatsTable.id, statId))
      .get();
    if (existing) return existing;
    const row = {
      id: statId,
      workspaceId,
      userId,
      currentStreakDays: 0,
      longestStreakDays: 0,
      lastLoggedDate: null,
      netWorthTier: 'Beginner',
      updatedAt: new Date().toISOString(),
    };
    db.insert(gamificationStatsTable).values(row).run();
    return row;
  },

  clearAllLocalWorkspaceData() {
    const sqlite = getMobileSqlite();
    const db = getMobileDb();
    sqlite.withTransactionSync(() => {
      db.delete(gamificationStatsTable).run();
      db.delete(marketRatesTable).run();
      db.delete(coupleLoanPaymentsTable).run();
      db.delete(coupleLoansTable).run();
      db.delete(creditCardStatementsTable).run();
      db.delete(duplicateDismissalsTable).run();
      db.delete(emoneyTerminalsTable).run();
      db.delete(allocationPocketsTable).run();
      db.delete(billsSubscriptionsTable).run();
      db.delete(goalsTable).run();
      db.delete(investmentHoldingsTable).run();
      db.delete(notificationDraftsTable).run();
      db.delete(notificationRulesTable).run();
      db.delete(syncOutboxTable).run();
      db.delete(syncCursorsTable).run();
      db.delete(workspaceInvitesTable).run();
      db.delete(workspaceMembersTable).run();
      db.delete(debtPaymentsTable).run();
      db.delete(debtsReceivablesTable).run();
      db.delete(autoCategoryRulesTable).run();
      db.delete(budgetsTable).run();
      db.delete(transactionSplitsTable).run();
      db.delete(transactionsTable).run();
      db.delete(categoriesTable).run();
      db.delete(walletLocalMediaTable).run();
      db.delete(walletsTable).run();
      db.delete(walletGroupsTable).run();
      db.delete(workspacesTable).run();
    });
  },
};

export type { BudgetBucket };
