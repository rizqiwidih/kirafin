import {
  type AssetClass,
  AutoCategoryRuleEntitySchema,
  applyLoanPayment,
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
  recomputeWalletBalance,
  type SplitBillMode,
  type SplitBillParticipantInput,
  SyncOutboxMutationSchema,
  type SyncOutboxTable,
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
import { getWebDb, type KirafinDexieDb } from './schema';

function createOutboxEntry(
  workspaceId: string,
  tableName: SyncOutboxTable,
  recordId: string,
  operation: 'upsert' | 'soft_delete',
  payload: unknown,
  nowIso: string,
) {
  return SyncOutboxMutationSchema.parse({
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
}

async function recomputeAndPersistWalletBalance(
  db: KirafinDexieDb,
  workspaceId: string,
  walletId: string,
) {
  const wallet = await db.wallets.get(walletId);
  if (!wallet || wallet.workspaceId !== workspaceId) return;

  const txs = await db.transactions.where('workspaceId').equals(workspaceId).toArray();
  const repayments = await db.debtPayments.where('workspaceId').equals(workspaceId).toArray();
  const debts = await db.debtsReceivables.where('workspaceId').equals(workspaceId).toArray();
  const debtMap = new Map(debts.map((d) => [d.id, d.kind]));

  const nextBalance = recomputeWalletBalance({
    walletId,
    openingBalanceMinor: wallet.openingBalanceMinor,
    transactions: txs,
    debtRepayments: repayments.map((p) => ({
      walletId: p.walletId,
      kind: debtMap.get(p.debtId) ?? 'receivable',
      amountMinor: p.amountMinor,
      deletedAt: p.deletedAt,
    })),
  });

  await db.wallets.update(walletId, { cachedBalanceMinor: nextBalance });
}

export function createWebRepository(db: KirafinDexieDb = getWebDb()) {
  return {
    async createWorkspaceWithDefaults(params: {
      name: string;
      type?: WorkspaceType;
      locale: Locale;
      userId: string;
      openingWalletName?: string;
      openingBalanceMinor?: number;
      paydayDay?: number;
      deviceId?: string;
    }) {
      const nowIso = new Date().toISOString();
      const deviceId = params.deviceId ?? 'web-local';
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

      await db.transaction(
        'rw',
        [db.workspaces, db.wallets, db.categories, db.syncOutbox],
        async () => {
          await db.workspaces.put(workspace);
          await db.syncOutbox.put(
            createOutboxEntry(workspaceId, 'workspaces', workspaceId, 'upsert', workspace, nowIso),
          );
          await db.wallets.put(initialWallet);
          await db.syncOutbox.put(
            createOutboxEntry(workspaceId, 'wallets', walletId, 'upsert', initialWallet, nowIso),
          );
          for (const category of categorySeeds) {
            await db.categories.put(category);
            await db.syncOutbox.put(
              createOutboxEntry(workspaceId, 'categories', category.id, 'upsert', category, nowIso),
            );
          }
        },
      );

      return { workspace, initialWallet, categories: categorySeeds };
    },

    async listWallets(params: { workspaceId: string; role: MemberRole; userId: string }) {
      const allWallets = await db.wallets
        .where('workspaceId')
        .equals(params.workspaceId)
        .filter((w) => !w.deletedAt)
        .toArray();

      return allWallets;
    },

    async createWallet(params: {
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
      deviceId?: string;
    }) {
      const nowIso = new Date().toISOString();
      const wallet = WalletEntitySchema.parse({
        id: generateUuidV7(),
        workspaceId: params.workspaceId,
        walletGroupId: params.walletGroupId ?? null,
        name: params.name,
        type: params.type,
        currencyCode: params.currencyCode ?? 'IDR',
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
        lastNfcSyncedAt: null,
        isArchived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
        version: 1,
        updatedByDeviceId: params.deviceId ?? 'web-local',
      });

      await db.transaction('rw', [db.wallets, db.syncOutbox], async () => {
        await db.wallets.put(wallet);
        await db.syncOutbox.put(
          createOutboxEntry(params.workspaceId, 'wallets', wallet.id, 'upsert', wallet, nowIso),
        );
      });

      return wallet;
    },

    async updateWalletWithOutbox(params: {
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
      isArchived?: boolean;
      deviceId?: string;
    }) {
      const existing = await db.wallets.get(params.walletId);
      if (!existing || existing.workspaceId !== params.workspaceId || existing.deletedAt) {
        return null;
      }
      const nowIso = new Date().toISOString();
      const updated = WalletEntitySchema.parse({
        ...existing,
        walletGroupId:
          params.walletGroupId !== undefined ? params.walletGroupId : existing.walletGroupId,
        name: params.name !== undefined ? params.name.trim() : existing.name,
        type: params.type ?? existing.type,
        currencyCode: params.currencyCode ?? existing.currencyCode,
        includeInTotalBalance:
          params.includeInTotalBalance !== undefined
            ? params.includeInTotalBalance
            : existing.includeInTotalBalance,
        creditLimitMinor:
          params.creditLimitMinor !== undefined
            ? params.creditLimitMinor
            : existing.creditLimitMinor,
        statementDay:
          params.statementDay !== undefined ? params.statementDay : existing.statementDay,
        dueDay: params.dueDay !== undefined ? params.dueDay : existing.dueDay,
        institutionCode:
          params.institutionCode !== undefined ? params.institutionCode : existing.institutionCode,
        colorToken: params.colorToken ?? existing.colorToken,
        iconKey: params.iconKey ?? existing.iconKey,
        textColorMode: params.textColorMode ?? existing.textColorMode,
        showNameOnCard:
          params.showNameOnCard !== undefined ? params.showNameOnCard : existing.showNameOnCard,
        showLogoOnCard:
          params.showLogoOnCard !== undefined ? params.showLogoOnCard : existing.showLogoOnCard,
        isArchived: params.isArchived !== undefined ? params.isArchived : existing.isArchived,
        updatedAt: nowIso,
        version: existing.version + 1,
        updatedByDeviceId: params.deviceId ?? 'web-local',
      });

      await db.transaction('rw', [db.wallets, db.syncOutbox], async () => {
        await db.wallets.put(updated);
        await db.syncOutbox.put(
          createOutboxEntry(params.workspaceId, 'wallets', updated.id, 'upsert', updated, nowIso),
        );
      });
      return updated;
    },

    async deleteWalletWithOutbox(params: {
      workspaceId: string;
      walletId: string;
      deviceId?: string;
    }) {
      const existing = await db.wallets.get(params.walletId);
      if (!existing || existing.workspaceId !== params.workspaceId) return;
      const nowIso = new Date().toISOString();
      const deleted = {
        ...existing,
        deletedAt: nowIso,
        updatedAt: nowIso,
        version: existing.version + 1,
        updatedByDeviceId: params.deviceId ?? 'web-local',
      };
      await db.transaction('rw', [db.wallets, db.walletLocalMedia, db.syncOutbox], async () => {
        await db.wallets.put(deleted);
        await db.walletLocalMedia.delete(params.walletId);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'wallets',
            params.walletId,
            'soft_delete',
            deleted,
            nowIso,
          ),
        );
      });
    },

    async listWalletGroups(workspaceId: string) {
      return db.walletGroups
        .where('workspaceId')
        .equals(workspaceId)
        .filter((g) => !g.deletedAt)
        .toArray();
    },

    async upsertWalletGroupWithOutbox(params: {
      id?: string;
      workspaceId: string;
      name: string;
      iconKey?: string;
      sortOrder?: number;
      deviceId?: string;
    }) {
      const nowIso = new Date().toISOString();
      const groupId = params.id ?? generateUuidV7();
      const existing = await db.walletGroups.get(groupId);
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
        updatedByDeviceId: params.deviceId ?? 'web-local',
      });
      await db.transaction('rw', [db.walletGroups, db.syncOutbox], async () => {
        await db.walletGroups.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'wallet_groups',
            record.id,
            'upsert',
            record,
            nowIso,
          ),
        );
      });
      return record;
    },

    async deleteWalletGroupWithOutbox(params: {
      workspaceId: string;
      groupId: string;
      deviceId?: string;
    }) {
      const existing = await db.walletGroups.get(params.groupId);
      if (!existing || existing.workspaceId !== params.workspaceId) return;
      const nowIso = new Date().toISOString();
      const deleted = {
        ...existing,
        deletedAt: nowIso,
        updatedAt: nowIso,
        version: existing.version + 1,
        updatedByDeviceId: params.deviceId ?? 'web-local',
      };
      await db.transaction('rw', [db.walletGroups, db.wallets, db.syncOutbox], async () => {
        await db.walletGroups.put(deleted);
        await db.wallets
          .where('walletGroupId')
          .equals(params.groupId)
          .modify({ walletGroupId: null, updatedAt: nowIso });
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'wallet_groups',
            params.groupId,
            'soft_delete',
            deleted,
            nowIso,
          ),
        );
      });
    },

    async listWalletLocalMediaMap() {
      const rows = await db.walletLocalMedia.toArray();
      return Object.fromEntries(rows.map((r) => [r.walletId, r]));
    },

    async upsertWalletLocalMedia(params: {
      walletId: string;
      cardImageUri?: string | null;
      logoImageUri?: string | null;
      computedLuminance?: number | null;
    }) {
      const existing = await db.walletLocalMedia.get(params.walletId);
      const record = {
        walletId: params.walletId,
        cardImageUri:
          params.cardImageUri !== undefined
            ? params.cardImageUri
            : (existing?.cardImageUri ?? null),
        logoImageUri:
          params.logoImageUri !== undefined
            ? params.logoImageUri
            : (existing?.logoImageUri ?? null),
        computedLuminance:
          params.computedLuminance !== undefined
            ? params.computedLuminance
            : (existing?.computedLuminance ?? null),
        updatedAt: new Date().toISOString(),
      };
      await db.walletLocalMedia.put(record);
      return record;
    },

    async deleteWalletLocalMedia(walletId: string) {
      await db.walletLocalMedia.delete(walletId);
    },

    async listTransactions(params: { workspaceId: string; role: MemberRole; userId: string }) {
      const accessible = await this.listWallets(params);
      const allowedIds = new Set(accessible.map((w) => w.id));
      const txs = await db.transactions
        .where('workspaceId')
        .equals(params.workspaceId)
        .filter((t) => !t.deletedAt && allowedIds.has(t.walletId))
        .toArray();
      return txs.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    },

    async listTransactionSplits(workspaceId: string) {
      return db.transactionSplits
        .where('workspaceId')
        .equals(workspaceId)
        .filter((split) => !split.deletedAt)
        .toArray();
    },

    async recordTransactionWithOutbox(params: {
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
      createdBy: string;
      deviceId?: string;
    }) {
      if (params.splits && params.splits.length > 0) {
        const splitCheck = validateTransactionSplits(params.amountMinor, params.splits);
        if (!splitCheck.valid) {
          throw new Error(splitCheck.reason);
        }
      }

      const nowIso = new Date().toISOString();
      const deviceId = params.deviceId ?? 'web-local';
      const tx = TransactionEntitySchema.parse({
        id: generateUuidV7(),
        workspaceId: params.workspaceId,
        walletId: params.walletId,
        counterpartyWalletId: params.counterpartyWalletId ?? null,
        categoryId: params.splits && params.splits.length > 0 ? null : (params.categoryId ?? null),
        type: params.type,
        amountMinor: params.amountMinor,
        currencyCode: 'IDR',
        fxRateToBase: 1,
        baseAmountMinor: params.amountMinor,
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

      await db.transaction(
        'rw',
        [
          db.transactions,
          db.transactionSplits,
          db.wallets,
          db.debtPayments,
          db.debtsReceivables,
          db.syncOutbox,
        ],
        async () => {
          await db.transactions.put(tx);
          await db.syncOutbox.put(
            createOutboxEntry(params.workspaceId, 'transactions', tx.id, 'upsert', tx, nowIso),
          );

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
              await db.transactionSplits.put(splitRow);
              await db.syncOutbox.put(
                createOutboxEntry(
                  params.workspaceId,
                  'transaction_splits',
                  splitRow.id,
                  'upsert',
                  splitRow,
                  nowIso,
                ),
              );
            }
          }

          await recomputeAndPersistWalletBalance(db, params.workspaceId, params.walletId);
          if (params.counterpartyWalletId) {
            await recomputeAndPersistWalletBalance(
              db,
              params.workspaceId,
              params.counterpartyWalletId,
            );
          }
        },
      );

      return tx;
    },

    async reconcileWalletBalanceWithOutbox(params: {
      workspaceId: string;
      walletId: string;
      actualPhysicalBalanceMinor: number;
      createdBy: string;
      deviceId?: string;
    }) {
      const wallet = await db.wallets.get(params.walletId);
      if (!wallet || wallet.workspaceId !== params.workspaceId) {
        throw new Error('Wallet not found for reconciliation');
      }
      const delta = computeReconciliationDelta(
        wallet.cachedBalanceMinor,
        params.actualPhysicalBalanceMinor,
      );
      if (delta.adjustmentAmountMinor === 0) return null;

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
        updatedByDeviceId: params.deviceId ?? 'web-local',
      });

      await db.transaction(
        'rw',
        [db.transactions, db.wallets, db.debtPayments, db.debtsReceivables, db.syncOutbox],
        async () => {
          await db.transactions.put(tx);
          await db.syncOutbox.put(
            createOutboxEntry(params.workspaceId, 'transactions', tx.id, 'upsert', tx, nowIso),
          );
          await recomputeAndPersistWalletBalance(db, params.workspaceId, params.walletId);
        },
      );

      return tx;
    },

    async recordSplitBillWithOutbox(params: {
      workspaceId: string;
      walletId: string;
      categoryId: string | null;
      totalBillMinor: number;
      mode: SplitBillMode;
      participants: readonly SplitBillParticipantInput[];
      merchantName?: string | null;
      createdBy: string;
      deviceId?: string;
    }) {
      const plan = buildSplitBillPlan({
        totalBillMinor: params.totalBillMinor,
        mode: params.mode,
        participants: params.participants,
      });
      const nowIso = new Date().toISOString();
      const deviceId = params.deviceId ?? 'web-local';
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
        note: null,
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

      await db.transaction(
        'rw',
        [db.transactions, db.debtsReceivables, db.debtPayments, db.wallets, db.syncOutbox],
        async () => {
          await db.transactions.put(tx);
          await db.syncOutbox.put(
            createOutboxEntry(params.workspaceId, 'transactions', tx.id, 'upsert', tx, nowIso),
          );
          for (const rec of receivables) {
            await db.debtsReceivables.put(rec);
            await db.syncOutbox.put(
              createOutboxEntry(
                params.workspaceId,
                'debts_receivables',
                rec.id,
                'upsert',
                rec,
                nowIso,
              ),
            );
          }
          await recomputeAndPersistWalletBalance(db, params.workspaceId, params.walletId);
        },
      );

      return { transaction: tx, receivables };
    },

    async listCategories(workspaceId: string) {
      const cats = await db.categories
        .where('workspaceId')
        .equals(workspaceId)
        .filter((c) => !c.deletedAt)
        .toArray();
      return cats.sort((a, b) => a.sortOrder - b.sortOrder);
    },

    async listBudgets(workspaceId: string, cycleKey: string) {
      return db.budgets
        .where('[workspaceId+cycleKey]')
        .equals([workspaceId, cycleKey])
        .filter((b) => !b.deletedAt)
        .toArray();
    },

    async listAutoCategoryRules(workspaceId: string) {
      const rows = await db.autoCategoryRules
        .where('workspaceId')
        .equals(workspaceId)
        .filter((r) => !r.deletedAt)
        .toArray();
      return rows.sort((a, b) => a.priority - b.priority);
    },

    async softDeleteTransactionWithOutbox(params: {
      workspaceId: string;
      transactionId: string;
      deviceId?: string;
    }) {
      const existing = await db.transactions.get(params.transactionId);
      if (!existing || existing.workspaceId !== params.workspaceId || existing.deletedAt) return;
      const nowIso = new Date().toISOString();
      const deleted = {
        ...existing,
        deletedAt: nowIso,
        updatedAt: nowIso,
        version: existing.version + 1,
        updatedByDeviceId: params.deviceId ?? 'web-local',
      };
      await db.transaction(
        'rw',
        [db.transactions, db.wallets, db.debtPayments, db.debtsReceivables, db.syncOutbox],
        async () => {
          await db.transactions.put(deleted);
          await db.syncOutbox.put(
            createOutboxEntry(
              params.workspaceId,
              'transactions',
              deleted.id,
              'soft_delete',
              deleted,
              nowIso,
            ),
          );
          await recomputeAndPersistWalletBalance(db, params.workspaceId, existing.walletId);
          if (existing.counterpartyWalletId) {
            await recomputeAndPersistWalletBalance(
              db,
              params.workspaceId,
              existing.counterpartyWalletId,
            );
          }
        },
      );
    },

    async upsertBudgetWithOutbox(params: {
      workspaceId: string;
      categoryId: string | null;
      cycleKey: string;
      limitMinor: number;
      alertThresholdPct?: number;
      deviceId?: string;
    }) {
      const nowIso = new Date().toISOString();
      const existing = await db.budgets
        .where('[workspaceId+cycleKey]')
        .equals([params.workspaceId, params.cycleKey])
        .filter((b) => !b.deletedAt && b.categoryId === params.categoryId)
        .first();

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
        updatedByDeviceId: params.deviceId ?? 'web-local',
      });

      await db.transaction('rw', [db.budgets, db.syncOutbox], async () => {
        await db.budgets.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(params.workspaceId, 'budgets', record.id, 'upsert', record, nowIso),
        );
      });

      return record;
    },

    async upsertAutoCategoryRuleWithOutbox(params: {
      workspaceId: string;
      pattern: string;
      matchType: 'contains' | 'regex';
      categoryId: string;
      priority?: number;
      deviceId?: string;
    }) {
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
        updatedByDeviceId: params.deviceId ?? 'web-local',
      });

      await db.transaction('rw', [db.autoCategoryRules, db.syncOutbox], async () => {
        await db.autoCategoryRules.put(rule);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'auto_category_rules',
            rule.id,
            'upsert',
            rule,
            nowIso,
          ),
        );
      });

      return rule;
    },

    async listWorkspaces() {
      return db.workspaces.filter((w) => !w.deletedAt).toArray();
    },

    async ensureCreatorMembership(params: {
      workspaceId: string;
      userId: string;
      role?: MemberRole;
    }) {
      const existing = await db.workspaceMembers
        .where('[workspaceId+userId]')
        .equals([params.workspaceId, params.userId])
        .first();
      if (existing && !existing.deletedAt) {
        return existing;
      }
      const nowIso = new Date().toISOString();
      const member = {
        id: existing?.id ?? generateUuidV7(),
        workspaceId: params.workspaceId,
        userId: params.userId,
        role: params.role ?? 'owner',
        joinedAt: existing?.joinedAt ?? nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };
      await db.transaction('rw', [db.workspaceMembers, db.syncOutbox], async () => {
        await db.workspaceMembers.put(member);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'workspace_members',
            member.id,
            'upsert',
            member,
            nowIso,
          ),
        );
      });
      return member;
    },

    async listWorkspaceMembers(workspaceId: string) {
      return db.workspaceMembers
        .where('workspaceId')
        .equals(workspaceId)
        .filter((m) => !m.deletedAt)
        .toArray();
    },

    async removeMember(params: { workspaceId: string; memberId: string }) {
      const nowIso = new Date().toISOString();
      const member = await db.workspaceMembers.get(params.memberId);
      if (!member) {
        return;
      }
      const updated = { ...member, deletedAt: nowIso, updatedAt: nowIso };
      await db.transaction('rw', [db.workspaceMembers, db.syncOutbox], async () => {
        await db.workspaceMembers.put(updated);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'workspace_members',
            params.memberId,
            'upsert',
            updated,
            nowIso,
          ),
        );
      });
    },

    async saveLocalInvite(params: {
      workspaceId: string;
      inviteCode: string;
      role: 'member';
      createdBy: string;
      expiresAt: string;
      maxUses: number;
    }) {
      const nowIso = new Date().toISOString();
      const record = {
        id: generateUuidV7(),
        workspaceId: params.workspaceId,
        inviteCode: params.inviteCode,
        role: params.role,
        createdBy: params.createdBy,
        expiresAt: params.expiresAt,
        maxUses: params.maxUses,
        usedCount: 0,
        revokedAt: null,
        createdAt: nowIso,
      };
      await db.transaction('rw', [db.workspaceInvites, db.syncOutbox], async () => {
        await db.workspaceInvites.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'workspace_invites',
            record.id,
            'upsert',
            record,
            nowIso,
          ),
        );
      });
      return record;
    },

    async listLocalInvites(workspaceId: string) {
      return db.workspaceInvites
        .where('workspaceId')
        .equals(workspaceId)
        .filter((inv) => !inv.revokedAt)
        .toArray();
    },

    async revokeLocalInvite(inviteId: string) {
      const invite = await db.workspaceInvites.get(inviteId);
      if (!invite) return;
      const nowIso = new Date().toISOString();
      const updated = { ...invite, revokedAt: nowIso };
      await db.transaction('rw', [db.workspaceInvites, db.syncOutbox], async () => {
        await db.workspaceInvites.put(updated);
        await db.syncOutbox.put(
          createOutboxEntry(
            invite.workspaceId,
            'workspace_invites',
            invite.id,
            'upsert',
            updated,
            nowIso,
          ),
        );
      });
    },

    async countPendingOutbox(workspaceId: string) {
      return db.syncOutbox.where('workspaceId').equals(workspaceId).count();
    },

    async listHoldings(workspaceId: string) {
      return db.investmentHoldings
        .where('workspaceId')
        .equals(workspaceId)
        .filter((h) => !h.deletedAt)
        .toArray();
    },

    async upsertHoldingWithOutbox(params: {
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
      const nowIso = new Date().toISOString();
      const rowId = params.id ?? generateUuidV7();
      const existing = await db.investmentHoldings.get(rowId);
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
        updatedByDeviceId: 'web-local',
      };
      await db.transaction('rw', [db.investmentHoldings, db.syncOutbox], async () => {
        await db.investmentHoldings.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'investment_holdings',
            rowId,
            'upsert',
            record,
            nowIso,
          ),
        );
      });
      return record;
    },

    async listEmoneyTerminals(workspaceId: string) {
      return db.emoneyTerminals
        .where('workspaceId')
        .equals(workspaceId)
        .filter((row) => !row.deletedAt)
        .toArray();
    },

    async upsertEmoneyTerminalWithOutbox(params: {
      workspaceId: string;
      terminalId: string;
      label: string;
      categoryId?: string | null;
    }) {
      const nowIso = new Date().toISOString();
      const existing = await db.emoneyTerminals
        .where('[workspaceId+terminalId]')
        .equals([params.workspaceId, params.terminalId])
        .first();
      const record = {
        id: existing?.id ?? generateUuidV7(),
        workspaceId: params.workspaceId,
        terminalId: params.terminalId,
        label: params.label,
        categoryId: params.categoryId ?? existing?.categoryId ?? null,
        lastSeenAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
        version: (existing?.version ?? 0) + 1,
        updatedByDeviceId: 'web-local',
      };
      await db.transaction('rw', [db.emoneyTerminals, db.syncOutbox], async () => {
        await db.emoneyTerminals.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'emoney_terminals',
            record.id,
            'upsert',
            record,
            nowIso,
          ),
        );
      });
      return record;
    },

    async listDuplicateDismissals(workspaceId: string) {
      return db.duplicateDismissals
        .where('workspaceId')
        .equals(workspaceId)
        .filter((row) => !row.deletedAt)
        .toArray();
    },

    async dismissDuplicateWithOutbox(params: {
      workspaceId: string;
      signature: string;
      transactionId?: string | null;
      dismissedBy: string;
    }) {
      const existing = await db.duplicateDismissals
        .where('[workspaceId+signature]')
        .equals([params.workspaceId, params.signature])
        .first();
      if (existing) {
        return existing;
      }
      const nowIso = new Date().toISOString();
      const record = {
        id: generateUuidV7(),
        workspaceId: params.workspaceId,
        signature: params.signature,
        kind: 'pair',
        transactionId: params.transactionId ?? null,
        dismissedBy: params.dismissedBy,
        updatedAt: nowIso,
        deletedAt: null,
        version: 1,
        updatedByDeviceId: 'web-local',
      };
      await db.transaction('rw', [db.duplicateDismissals, db.syncOutbox], async () => {
        await db.duplicateDismissals.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'duplicate_dismissals',
            record.id,
            'upsert',
            record,
            nowIso,
          ),
        );
      });
      return record;
    },

    async listCardStatements(workspaceId: string) {
      return db.creditCardStatements
        .where('workspaceId')
        .equals(workspaceId)
        .filter((statement) => !statement.deletedAt)
        .toArray();
    },

    async saveCardStatementWithOutbox(params: {
      workspaceId: string;
      walletId: string;
      cycleKey: string;
      statementMinor: number;
      minimumDueMinor: number;
      closeDate: string;
      dueDate: string;
    }) {
      const nowIso = new Date().toISOString();
      const existing = await db.creditCardStatements
        .where('[walletId+cycleKey]')
        .equals([params.walletId, params.cycleKey])
        .first();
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
        updatedByDeviceId: 'web-local',
      };
      await db.transaction('rw', [db.creditCardStatements, db.syncOutbox], async () => {
        await db.creditCardStatements.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'credit_card_statements',
            rowId,
            'upsert',
            record,
            nowIso,
          ),
        );
      });
      return record;
    },

    async payCardStatementWithOutbox(params: {
      workspaceId: string;
      statementId: string;
      sourceWalletId: string;
      amountMinor: number;
      createdBy: string;
    }) {
      const statement = await db.creditCardStatements.get(params.statementId);
      if (!statement) {
        throw new Error('Statement not found');
      }
      if (statement.paidAt) {
        return {
          statementId: statement.id,
          transactionId: statement.paymentTransactionId ?? '',
        };
      }
      const tx = await this.recordTransactionWithOutbox({
        workspaceId: params.workspaceId,
        walletId: params.sourceWalletId,
        counterpartyWalletId: statement.walletId,
        type: 'transfer',
        amountMinor: params.amountMinor,
        note: `Card statement ${statement.cycleKey}`,
        createdBy: params.createdBy,
      });
      const nowIso = new Date().toISOString();
      const updated = {
        ...statement,
        paidAt: nowIso,
        paymentTransactionId: tx.id,
        updatedAt: nowIso,
        version: statement.version + 1,
      };
      await db.transaction('rw', [db.creditCardStatements, db.syncOutbox], async () => {
        await db.creditCardStatements.put(updated);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'credit_card_statements',
            statement.id,
            'upsert',
            updated,
            nowIso,
          ),
        );
      });
      return { statementId: statement.id, transactionId: tx.id };
    },

    async listCoupleLoans(workspaceId: string) {
      return db.coupleLoans
        .where('workspaceId')
        .equals(workspaceId)
        .filter((loan) => !loan.deletedAt)
        .toArray();
    },

    async listCoupleLoanPayments(loanId: string) {
      return db.coupleLoanPayments
        .where('loanId')
        .equals(loanId)
        .filter((payment) => !payment.deletedAt)
        .toArray();
    },

    async upsertCoupleLoanWithOutbox(params: {
      id?: string;
      workspaceId: string;
      lenderUserId: string;
      borrowerUserId: string;
      principalMinor: number;
      remainingMinor: number;
      dueDate?: string | null;
      note?: string | null;
    }) {
      const nowIso = new Date().toISOString();
      const rowId = params.id ?? generateUuidV7();
      const existing = await db.coupleLoans.get(rowId);
      const record = {
        id: rowId,
        workspaceId: params.workspaceId,
        lenderUserId: params.lenderUserId,
        borrowerUserId: params.borrowerUserId,
        principalMinor: params.principalMinor,
        remainingMinor: params.remainingMinor,
        dueDate: params.dueDate ?? null,
        note: params.note ?? null,
        status: (params.remainingMinor === 0 ? 'settled' : 'open') as 'open' | 'settled',
        updatedAt: nowIso,
        deletedAt: null,
        version: (existing?.version ?? 0) + 1,
        updatedByDeviceId: 'web-local',
      };
      await db.transaction('rw', [db.coupleLoans, db.syncOutbox], async () => {
        await db.coupleLoans.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(params.workspaceId, 'couple_loans', rowId, 'upsert', record, nowIso),
        );
      });
      return record;
    },

    async recordCoupleLoanPaymentWithOutbox(params: {
      workspaceId: string;
      loanId: string;
      amountMinor: number;
      paidAt?: string;
      transactionId?: string | null;
    }) {
      const nowIso = new Date().toISOString();
      const loan = await db.coupleLoans.get(params.loanId);
      if (!loan) {
        throw new Error('Couple loan not found');
      }
      const paymentMinor = Math.min(params.amountMinor, loan.remainingMinor);
      if (paymentMinor <= 0) {
        throw new Error('Payment must be positive');
      }
      const updated = applyLoanPayment(loan, paymentMinor);
      const payment = {
        id: generateUuidV7(),
        workspaceId: params.workspaceId,
        loanId: params.loanId,
        amountMinor: paymentMinor,
        paidAt: params.paidAt ?? nowIso,
        transactionId: params.transactionId ?? null,
        updatedAt: nowIso,
        deletedAt: null,
        version: 1,
        updatedByDeviceId: 'web-local',
      };
      const loanRecord = {
        ...loan,
        remainingMinor: updated.remainingMinor,
        status: updated.status,
        updatedAt: nowIso,
        version: loan.version + 1,
      };
      await db.transaction(
        'rw',
        [db.coupleLoans, db.coupleLoanPayments, db.syncOutbox],
        async () => {
          await db.coupleLoans.put(loanRecord);
          await db.coupleLoanPayments.put(payment);
          await db.syncOutbox.put(
            createOutboxEntry(
              params.workspaceId,
              'couple_loans',
              params.loanId,
              'upsert',
              loanRecord,
              nowIso,
            ),
          );
          await db.syncOutbox.put(
            createOutboxEntry(
              params.workspaceId,
              'couple_loan_payments',
              payment.id,
              'upsert',
              payment,
              nowIso,
            ),
          );
        },
      );
      return { loan: loanRecord, payment };
    },

    async listGoals(workspaceId: string) {
      return db.goals
        .where('workspaceId')
        .equals(workspaceId)
        .filter((g) => !g.deletedAt)
        .toArray();
    },

    async upsertGoalWithOutbox(params: {
      id?: string;
      workspaceId: string;
      linkedWalletId?: string | null;
      name: string;
      targetMinor: number;
      savedMinor: number;
      targetDate?: string | null;
      isEmergencyFund?: boolean;
    }) {
      const nowIso = new Date().toISOString();
      const rowId = params.id ?? generateUuidV7();
      const existing = await db.goals.get(rowId);
      const record = {
        id: rowId,
        workspaceId: params.workspaceId,
        linkedWalletId: params.linkedWalletId ?? null,
        name: params.name.trim(),
        targetMinor: params.targetMinor,
        savedMinor: params.savedMinor,
        targetDate: params.targetDate ?? null,
        isEmergencyFund: params.isEmergencyFund ?? false,
        updatedAt: nowIso,
        deletedAt: null,
        version: (existing?.version ?? 0) + 1,
        updatedByDeviceId: 'web-local',
      };
      await db.transaction('rw', [db.goals, db.syncOutbox], async () => {
        await db.goals.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(params.workspaceId, 'goals', rowId, 'upsert', record, nowIso),
        );
      });
      return record;
    },

    async listBills(workspaceId: string) {
      return db.billsSubscriptions
        .where('workspaceId')
        .equals(workspaceId)
        .filter((b) => !b.deletedAt)
        .toArray();
    },

    async upsertBillWithOutbox(params: {
      id?: string;
      workspaceId: string;
      walletId?: string | null;
      name: string;
      amountMinor: number;
      billingDay: number;
      cadence?: 'monthly' | 'quarterly' | 'yearly';
      nextDueDate: string;
    }) {
      const nowIso = new Date().toISOString();
      const rowId = params.id ?? generateUuidV7();
      const existing = await db.billsSubscriptions.get(rowId);
      const record = {
        id: rowId,
        workspaceId: params.workspaceId,
        walletId: params.walletId ?? null,
        name: params.name.trim(),
        amountMinor: params.amountMinor,
        previousAmountMinor: existing ? existing.amountMinor : null,
        billingDay: params.billingDay,
        cadence: params.cadence ?? 'monthly',
        remindDaysBefore: [3, 1],
        nextDueDate: params.nextDueDate,
        isActive: true,
        updatedAt: nowIso,
        deletedAt: null,
        version: (existing?.version ?? 0) + 1,
        updatedByDeviceId: 'web-local',
      };
      await db.transaction('rw', [db.billsSubscriptions, db.syncOutbox], async () => {
        await db.billsSubscriptions.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'bills_subscriptions',
            rowId,
            'upsert',
            record,
            nowIso,
          ),
        );
      });
      return record;
    },

    async listDebts(workspaceId: string) {
      return db.debtsReceivables
        .where('workspaceId')
        .equals(workspaceId)
        .filter((d) => !d.deletedAt)
        .toArray();
    },

    async listAllocationPockets(workspaceId: string) {
      return db.allocationPockets
        .where('workspaceId')
        .equals(workspaceId)
        .filter((p) => !p.deletedAt)
        .toArray();
    },

    async upsertAllocationPocketWithOutbox(params: {
      id?: string;
      workspaceId: string;
      kind: 'zakat' | 'charity' | 'tax' | 'custom';
      name: string;
      percentageBps: number;
      accumulatedMinor?: number;
    }) {
      const nowIso = new Date().toISOString();
      const rowId = params.id ?? generateUuidV7();
      const existing = await db.allocationPockets.get(rowId);
      const record = {
        id: rowId,
        workspaceId: params.workspaceId,
        kind: params.kind,
        name: params.name.trim(),
        percentageBps: params.percentageBps,
        accumulatedMinor: params.accumulatedMinor ?? existing?.accumulatedMinor ?? 0,
        autoAllocateOnIncome: true,
        isActive: true,
        updatedAt: nowIso,
        deletedAt: null,
        version: (existing?.version ?? 0) + 1,
        updatedByDeviceId: 'web-local',
      };
      await db.transaction('rw', [db.allocationPockets, db.syncOutbox], async () => {
        await db.allocationPockets.put(record);
        await db.syncOutbox.put(
          createOutboxEntry(
            params.workspaceId,
            'allocation_pockets',
            rowId,
            'upsert',
            record,
            nowIso,
          ),
        );
      });
      return record;
    },

    async listMarketRates() {
      return db.marketRates.toArray();
    },

    async saveMarketRates(
      rates: ReadonlyArray<{ symbol: string; rate: number; source: string; fetchedAt: string }>,
    ) {
      await db.marketRates.bulkPut([...rates]);
    },

    async clearAllLocalWorkspaceData() {
      await db.transaction('rw', db.tables, async () => {
        for (const table of db.tables) {
          await table.clear();
        }
      });
    },
  };
}
