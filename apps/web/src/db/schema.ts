import type {
  AutoCategoryRuleEntity,
  BudgetEntity,
  CategoryEntity,
  DebtReceivableEntity,
  SyncOutboxMutation,
  TransactionEntity,
  TransactionSplitEntity,
  WalletEntity,
  WalletGroupEntity,
  WorkspaceEntity,
} from '@kirafin/core';
import Dexie, { type EntityTable } from 'dexie';

export interface DebtPaymentRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly debtId: string;
  readonly walletId: string;
  readonly transactionId: string | null;
  readonly amountMinor: number;
  readonly paidAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface CoupleLoanRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly lenderUserId: string;
  readonly borrowerUserId: string;
  readonly principalMinor: number;
  readonly remainingMinor: number;
  readonly dueDate: string | null;
  readonly note: string | null;
  readonly status: 'open' | 'settled';
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface CoupleLoanPaymentRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly loanId: string;
  readonly amountMinor: number;
  readonly paidAt: string;
  readonly transactionId: string | null;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface CreditCardStatementRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly walletId: string;
  readonly cycleKey: string;
  readonly statementMinor: number;
  readonly minimumDueMinor: number;
  readonly closeDate: string;
  readonly dueDate: string;
  readonly paidAt: string | null;
  readonly paymentTransactionId: string | null;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface DuplicateDismissalRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly signature: string;
  readonly kind: string;
  readonly transactionId: string | null;
  readonly dismissedBy: string | null;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface EmoneyTerminalRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly terminalId: string;
  readonly label: string;
  readonly categoryId: string | null;
  readonly lastSeenAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface SyncCursorRecord {
  readonly workspaceId: string;
  readonly lastPulledAt: string;
}

export interface WorkspaceMemberRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly userId: string;
  readonly role: 'owner' | 'member';
  readonly joinedAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

export interface WorkspaceInviteRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly inviteCode: string;
  readonly role: 'member';
  readonly createdBy: string;
  readonly expiresAt: string;
  readonly maxUses: number;
  readonly usedCount: number;
  readonly revokedAt: string | null;
  readonly createdAt: string;
}

export interface NotificationRuleRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly packageName: string;
  readonly providerName: string;
  readonly defaultWalletId: string | null;
  readonly txType: 'expense' | 'income' | 'transfer';
  readonly amountRegex: string;
  readonly merchantRegex: string | null;
  readonly includeKeywords: readonly string[];
  readonly excludeKeywords: readonly string[];
  readonly isBuiltin: boolean;
  readonly isEnabled: boolean;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface InvestmentHoldingRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly walletId: string;
  readonly assetClass:
    | 'gold'
    | 'silver'
    | 'stock'
    | 'etf'
    | 'mutual_fund'
    | 'bond'
    | 'crypto'
    | 'forex';
  readonly symbol: string;
  readonly displayName: string;
  readonly quantity: number;
  readonly avgBuyPriceMinor: number;
  readonly manualPriceMinor: number | null;
  readonly currencyCode: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface GoalRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly linkedWalletId: string | null;
  readonly name: string;
  readonly targetMinor: number;
  readonly savedMinor: number;
  readonly targetDate: string | null;
  readonly isEmergencyFund: boolean;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface BillSubscriptionRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly walletId: string | null;
  readonly name: string;
  readonly amountMinor: number;
  readonly previousAmountMinor: number | null;
  readonly billingDay: number;
  readonly cadence: 'monthly' | 'quarterly' | 'yearly';
  readonly remindDaysBefore: readonly number[];
  readonly nextDueDate: string;
  readonly isActive: boolean;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface AllocationPocketRecord {
  readonly id: string;
  readonly workspaceId: string;
  readonly kind: 'zakat' | 'charity' | 'tax' | 'custom';
  readonly name: string;
  readonly percentageBps: number;
  readonly accumulatedMinor: number;
  readonly autoAllocateOnIncome: boolean;
  readonly isActive: boolean;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly version: number;
  readonly updatedByDeviceId: string;
}

export interface MarketRateRecord {
  readonly symbol: string;
  readonly rate: number;
  readonly source: string;
  readonly fetchedAt: string;
}

export interface WalletLocalMediaRecord {
  readonly walletId: string;
  readonly cardImageUri: string | null;
  readonly logoImageUri: string | null;
  readonly computedLuminance: number | null;
  readonly updatedAt: string;
}

export class KirafinDexieDb extends Dexie {
  workspaces!: EntityTable<WorkspaceEntity, 'id'>;
  walletGroups!: EntityTable<WalletGroupEntity, 'id'>;
  wallets!: EntityTable<WalletEntity, 'id'>;
  walletLocalMedia!: EntityTable<WalletLocalMediaRecord, 'walletId'>;
  categories!: EntityTable<CategoryEntity, 'id'>;
  transactions!: EntityTable<TransactionEntity, 'id'>;
  transactionSplits!: EntityTable<TransactionSplitEntity, 'id'>;
  budgets!: EntityTable<BudgetEntity, 'id'>;
  autoCategoryRules!: EntityTable<AutoCategoryRuleEntity, 'id'>;
  debtsReceivables!: EntityTable<DebtReceivableEntity, 'id'>;
  debtPayments!: EntityTable<DebtPaymentRecord, 'id'>;
  coupleLoans!: EntityTable<CoupleLoanRecord, 'id'>;
  coupleLoanPayments!: EntityTable<CoupleLoanPaymentRecord, 'id'>;
  creditCardStatements!: EntityTable<CreditCardStatementRecord, 'id'>;
  duplicateDismissals!: EntityTable<DuplicateDismissalRecord, 'id'>;
  emoneyTerminals!: EntityTable<EmoneyTerminalRecord, 'id'>;
  syncOutbox!: EntityTable<SyncOutboxMutation, 'mutationId'>;
  syncCursors!: EntityTable<SyncCursorRecord, 'workspaceId'>;
  workspaceMembers!: EntityTable<WorkspaceMemberRecord, 'id'>;
  workspaceInvites!: EntityTable<WorkspaceInviteRecord, 'id'>;
  notificationRules!: EntityTable<NotificationRuleRecord, 'id'>;
  investmentHoldings!: EntityTable<InvestmentHoldingRecord, 'id'>;
  goals!: EntityTable<GoalRecord, 'id'>;
  billsSubscriptions!: EntityTable<BillSubscriptionRecord, 'id'>;
  allocationPockets!: EntityTable<AllocationPocketRecord, 'id'>;
  marketRates!: EntityTable<MarketRateRecord, 'symbol'>;

  constructor(dbName = 'kirafin_local') {
    super(dbName);
    this.version(1).stores({
      workspaces: 'id, updatedAt, deletedAt',
      wallets: 'id, workspaceId, [workspaceId+deletedAt]',
      childWalletAssignments: 'compositeId, [workspaceId+userId], walletId',
      categories: 'id, workspaceId, [workspaceId+sortOrder]',
      transactions:
        'id, workspaceId, walletId, occurredAt, [workspaceId+occurredAt], [workspaceId+walletId]',
      transactionSplits: 'id, workspaceId, transactionId',
      budgets: 'id, workspaceId, [workspaceId+cycleKey]',
      autoCategoryRules: 'id, workspaceId, priority',
      debtsReceivables: 'id, workspaceId, sourceTransactionId',
      debtPayments: 'id, workspaceId, debtId, walletId',
      syncOutbox: 'mutationId, workspaceId, createdAt',
      syncCursors: 'workspaceId',
    });
    this.version(2).stores({
      workspaceMembers: 'id, workspaceId, [workspaceId+userId]',
      workspaceInvites: 'id, workspaceId, inviteCode',
    });
    this.version(3).stores({
      notificationRules: 'id, workspaceId, packageName',
    });
    this.version(4).stores({
      investmentHoldings: 'id, workspaceId, assetClass',
      goals: 'id, workspaceId, isEmergencyFund',
      billsSubscriptions: 'id, workspaceId, nextDueDate',
      allocationPockets: 'id, workspaceId, kind',
      marketRates: 'symbol',
    });
    this.version(5).stores({
      walletGroups: 'id, workspaceId, [workspaceId+deletedAt]',
      wallets: 'id, workspaceId, walletGroupId, cardUidHash, [workspaceId+deletedAt]',
      walletLocalMedia: 'walletId',
    });
    this.version(6)
      .stores({
        workspaceMembers: 'id, workspaceId, [workspaceId+userId]',
        workspaceInvites: 'id, workspaceId, inviteCode',
        childWalletAssignments: null,
      })
      .upgrade(async (tx) => {
        const members = tx.table('workspaceMembers');
        await members.toCollection().modify((member: { role: string }) => {
          member.role = member.role === 'admin' ? 'owner' : 'member';
        });
        await tx
          .table('workspaceInvites')
          .toCollection()
          .modify((invite: { role: string }) => {
            invite.role = 'member';
          });

        const rows = (await members.toArray()) as Array<{
          id: string;
          workspaceId: string;
          role: string;
          joinedAt: string;
          deletedAt: string | null;
        }>;
        const owners = new Map<string, typeof rows>();
        for (const row of rows) {
          if (row.role !== 'owner' || row.deletedAt) continue;
          const group = owners.get(row.workspaceId) ?? [];
          group.push(row);
          owners.set(row.workspaceId, group);
        }
        for (const group of owners.values()) {
          group.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt) || a.id.localeCompare(b.id));
          for (const extra of group.slice(1)) {
            await members.update(extra.id, { role: 'member' });
          }
        }
      });
    this.version(7).stores({
      coupleLoans: 'id, workspaceId, [workspaceId+status]',
      coupleLoanPayments: 'id, workspaceId, loanId',
    });
    this.version(8).stores({
      creditCardStatements: 'id, workspaceId, walletId, [walletId+cycleKey]',
    });
    this.version(9).stores({
      duplicateDismissals: 'id, workspaceId, [workspaceId+signature]',
    });
    this.version(10).stores({
      emoneyTerminals: 'id, workspaceId, [workspaceId+terminalId]',
    });
  }
}

let sharedWebDb: KirafinDexieDb | null = null;

export function getWebDb(): KirafinDexieDb {
  if (!sharedWebDb) {
    sharedWebDb = new KirafinDexieDb();
  }
  return sharedWebDb;
}
