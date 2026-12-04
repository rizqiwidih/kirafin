import {
  generateUuidV7,
  type Locale,
  type LocaleMode,
  mapRecordToCamelCase,
  type PaydayWeekendShift,
  type SyncOutboxMutation,
  shouldAcceptIncomingRecord,
  type ThemeMode,
  type TonePersona,
  type WorkspaceType,
} from '@kirafin/core';
import type { RealtimeChannel, SupabaseClient, User } from '@supabase/supabase-js';
import { eq } from 'drizzle-orm';
import { getMobileDb, getMobileSqlite } from '../db/client';
import { mobileRepository } from '../db/repository';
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
  goalsTable,
  investmentHoldingsTable,
  syncCursorsTable,
  syncOutboxTable,
  transactionSplitsTable,
  transactionsTable,
  walletGroupsTable,
  walletsTable,
  workspacesTable,
} from '../db/schema';
import { usePreferencesStore, useSessionStore, useSyncStore } from '../stores';
import {
  isMissingRemoteTableError,
  normalizeCloudMemberRole,
  type PushOutboxResult,
  runOutboxPushWithTransport,
  type SyncTransport,
} from './outboxPush';
import { getMobileSupabase } from './supabase';

export {
  isMissingRemoteTableError,
  normalizeCloudMemberRole,
  type PushOutboxResult,
  runOutboxPushWithTransport,
  type SyncTransport,
};

const SYNC_TABLES = [
  'workspaces',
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
] as const;

const SYNC_PAGE_SIZE = 500;

const OPTIONAL_EXTENSION_TABLES = new Set<string>([
  'couple_loans',
  'couple_loan_payments',
  'credit_card_statements',
  'duplicate_dismissals',
  'emoney_terminals',
]);

let activeSyncPromise: Promise<{ restoredCloudCount: number }> | null = null;

function prepareOutgoingPayload(
  tableName: string,
  snakePayload: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...snakePayload };
  if (tableName === 'bills_subscriptions' && 'remind_days_before_json' in out) {
    const rawJson = String(out.remind_days_before_json ?? '[3,1]');
    try {
      out.remind_days_before = JSON.parse(rawJson) as number[];
    } catch {
      out.remind_days_before = [3, 1];
    }
    delete out.remind_days_before_json;
  }
  return out;
}

function normalizeIncomingCamelRecord(
  tableName: string,
  camel: Record<string, unknown>,
): Record<string, unknown> {
  if (tableName === 'bills_subscriptions') {
    const remind = camel.remindDaysBefore;
    if (Array.isArray(remind)) {
      camel.remindDaysBeforeJson = JSON.stringify(remind);
    } else if (typeof camel.remindDaysBeforeJson !== 'string') {
      camel.remindDaysBeforeJson = '[3,1]';
    }
    delete camel.remindDaysBefore;
  }
  return camel;
}

export function createSupabaseRestTransport(): SyncTransport | null {
  const client = getMobileSupabase();
  if (!client) return null;

  return {
    async upsertRow(tableName, snakePayload) {
      const cleanPayload = prepareOutgoingPayload(tableName, snakePayload);
      const conflictTarget = UPSERT_CONFLICT_TARGETS[tableName] ?? 'id';
      const { error, status } = await client
        .from(tableName)
        .upsert(cleanPayload, { onConflict: conflictTarget });
      if (!error) return { ok: true, status: status || 200 };
      return { ok: false, status: status || 500, errorMessage: error.message };
    },
    async fetchDelta(tableName, workspaceId, sinceIso) {
      const col = tableName === 'workspaces' ? 'id' : 'workspace_id';
      const rows: Record<string, unknown>[] = [];
      let pageCursor: { updatedAtIso: string; id: string } | null = null;

      for (;;) {
        let query = client
          .from(tableName)
          .select('*')
          .eq(col, workspaceId)
          .order('updated_at', { ascending: true })
          .order('id', { ascending: true })
          .limit(SYNC_PAGE_SIZE);

        // PostgREST requires double-quoted values for reserved characters (the
        // timestamp's `:`), so the keyset predicate is safe as-is.
        query = pageCursor
          ? query.or(
              `updated_at.gt."${pageCursor.updatedAtIso}",and(updated_at.eq."${pageCursor.updatedAtIso}",id.gt."${pageCursor.id}")`,
            )
          : query.gt('updated_at', sinceIso);

        const { data, error } = await query;
        if (error || !data) {
          throw new Error(`Failed to fetch ${tableName}: ${error?.message ?? 'no data'}`);
        }
        rows.push(...data);
        if (data.length < SYNC_PAGE_SIZE) break;

        const last = data[data.length - 1] as Record<string, unknown>;
        // Keep the exact server timestamp; Date#toISOString truncates
        // microseconds and would make the keyset predicate re-fetch the row.
        pageCursor = {
          updatedAtIso: String(last.updated_at),
          id: String(last.id),
        };
      }

      return rows;
    },
  };
}

async function getAuthenticatedCloudUser(client: SupabaseClient): Promise<User | null> {
  try {
    const sessionRes = await client.auth.getSession();
    const sessionUser = sessionRes.data.session?.user;
    if (sessionUser) return sessionUser;
    const userRes = await client.auth.getUser();
    return userRes.data.user ?? null;
  } catch {
    return null;
  }
}

async function syncUserProfileWithCloud(client: SupabaseClient, user: User): Promise<void> {
  const prefs = usePreferencesStore.getState();
  const nowIso = new Date().toISOString();

  const { data: cloudProfile } = await client
    .from('user_profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (cloudProfile) {
    const cloudName = String(cloudProfile.display_name ?? '').trim();
    if (!prefs.nickname.trim() && cloudName && cloudName !== 'Member') {
      prefs.setNickname(cloudName);
    }
    const cloudTheme = cloudProfile.theme_mode as ThemeMode | undefined;
    if (cloudTheme && !prefs.hasCompletedOnboarding) {
      prefs.setThemeMode(cloudTheme);
    }
    const cloudTone = cloudProfile.tone_persona as TonePersona | undefined;
    if (cloudTone && !prefs.hasCompletedOnboarding) {
      prefs.setTonePersona(cloudTone);
    }
    const cloudLocaleMode = cloudProfile.locale_mode as LocaleMode | undefined;
    if (cloudLocaleMode && !prefs.hasCompletedOnboarding) {
      const nextLocale: Locale = cloudLocaleMode === 'en' ? 'en' : 'id';
      prefs.setLocaleMode(cloudLocaleMode, nextLocale);
    }
    return;
  }

  const displayName =
    prefs.nickname.trim() ||
    (user.user_metadata?.display_name as string | undefined) ||
    (user.user_metadata?.full_name as string | undefined) ||
    user.email?.split('@')[0] ||
    'Member';

  await client.from('user_profiles').upsert(
    {
      id: user.id,
      display_name: displayName,
      avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
      locale_mode: prefs.localeMode,
      tone_persona: prefs.tonePersona,
      theme_mode: prefs.themeMode,
      gamification_enabled: prefs.gamificationEnabled,
      updated_at: nowIso,
    },
    { onConflict: 'id' },
  );
}

export async function pushUserProfileToCloud(): Promise<void> {
  const client = getMobileSupabase();
  if (!client) return;
  const user = await getAuthenticatedCloudUser(client);
  if (!user) return;
  const prefs = usePreferencesStore.getState();
  const displayName =
    prefs.nickname.trim() ||
    (user.user_metadata?.display_name as string | undefined) ||
    user.email?.split('@')[0] ||
    'Member';

  await client.from('user_profiles').upsert(
    {
      id: user.id,
      display_name: displayName,
      avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
      locale_mode: prefs.localeMode,
      tone_persona: prefs.tonePersona,
      theme_mode: prefs.themeMode,
      gamification_enabled: prefs.gamificationEnabled,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
}

export async function ensureCloudWorkspaceProvisioned(workspaceId: string): Promise<{
  authenticated: boolean;
  provisioned: boolean;
  errorMessage?: string;
}> {
  const client = getMobileSupabase();
  if (!client) return { authenticated: false, provisioned: false };

  const user = await getAuthenticatedCloudUser(client);
  if (!user) return { authenticated: false, provisioned: false };

  mobileRepository.rebindOfflineUserToAuthenticatedUser(user.id);
  await syncUserProfileWithCloud(client, user);

  const db = getMobileDb();
  const localWs = db
    .select()
    .from(workspacesTable)
    .where(eq(workspacesTable.id, workspaceId))
    .get();
  if (!localWs) {
    return { authenticated: true, provisioned: false };
  }

  const { data: existingMember } = await client
    .from('workspace_members')
    .select('id, role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle();

  if (existingMember) {
    return { authenticated: true, provisioned: true };
  }

  const { data: existingWs } = await client
    .from('workspaces')
    .select('id, created_by')
    .eq('id', workspaceId)
    .maybeSingle();

  if (!existingWs) {
    // Use INSERT (not UPSERT) so Postgres does not require existing UPDATE membership before first member insert.
    const { error: wsErr } = await client.from('workspaces').insert({
      id: localWs.id,
      name: localWs.name,
      type: localWs.type,
      base_currency: localWs.baseCurrency,
      payday_day: localWs.paydayDay,
      payday_weekend_shift: localWs.paydayWeekendShift,
      budget_needs_pct: localWs.budgetNeedsPct,
      budget_wants_pct: localWs.budgetWantsPct,
      budget_savings_pct: localWs.budgetSavingsPct,
      emergency_fund_months: localWs.emergencyFundMonths,
      created_by: user.id,
      created_at: localWs.createdAt,
      updated_at: localWs.updatedAt,
      deleted_at: localWs.deletedAt,
      version: localWs.version,
      updated_by_device_id: localWs.updatedByDeviceId,
    });
    if (wsErr && wsErr.code !== '23505') {
      return { authenticated: true, provisioned: false, errorMessage: wsErr.message };
    }
  }

  const nowIso = new Date().toISOString();
  const { error: memberErr } = await client.from('workspace_members').insert({
    id: generateUuidV7(),
    workspace_id: workspaceId,
    user_id: user.id,
    role: 'owner',
    joined_at: nowIso,
    updated_at: nowIso,
    deleted_at: null,
  });

  if (!memberErr || memberErr.code === '23505') {
    return { authenticated: true, provisioned: true };
  }
  return { authenticated: true, provisioned: false, errorMessage: memberErr.message };
}

const OUTBOX_PUSH_ORDER: Record<string, number> = {
  workspaces: 0,
  wallet_groups: 1,
  wallets: 2,
  categories: 3,
  auto_category_rules: 4,
  budgets: 5,
  goals: 6,
  bills_subscriptions: 7,
  debts_receivables: 8,
  investment_holdings: 9,
  allocation_pockets: 10,
  transactions: 11,
  transaction_splits: 12,
  debt_payments: 13,
  couple_loans: 14,
  couple_loan_payments: 15,
  credit_card_statements: 16,
  duplicate_dismissals: 17,
  emoney_terminals: 18,
  workspace_invites: 19,
};

const UPSERT_CONFLICT_TARGETS: Record<string, string> = {
  workspace_members: 'workspace_id,user_id',
  credit_card_statements: 'wallet_id,cycle_key',
  duplicate_dismissals: 'workspace_id,signature',
  emoney_terminals: 'workspace_id,terminal_id',
};

const pendingSyncTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function scheduleWorkspaceSync(workspaceId: string, delayMs = 350): void {
  const userId = useSessionStore.getState().user.id;
  if (!workspaceId || !userId || userId === 'offline-local-user') return;
  const existing = pendingSyncTimers.get(workspaceId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    pendingSyncTimers.delete(workspaceId);
    void syncActiveWorkspaceMobile(workspaceId);
  }, delayMs);
  pendingSyncTimers.set(workspaceId, timer);
}

export async function syncActiveWorkspaceMobile(workspaceId: string): Promise<void> {
  const transport = createSupabaseRestTransport();
  if (!transport) {
    useSyncStore.getState().setSyncStatus('offline', null);
    return;
  }

  const client = getMobileSupabase();
  if (client) {
    const user = await getAuthenticatedCloudUser(client);
    if (!user) {
      useSyncStore.getState().setSyncStatus('offline', null);
      return;
    }
    const prov = await ensureCloudWorkspaceProvisioned(workspaceId);
    if (!prov.provisioned) {
      useSyncStore
        .getState()
        .setSyncStatus(
          'error',
          prov.errorMessage ?? 'Menunggu penyelarasan keanggotaan workspace di cloud.',
        );
      return;
    }
  }

  const db = getMobileDb();
  const sqlite = getMobileSqlite();
  useSyncStore.getState().setSyncStatus('syncing', null);

  try {
    const outboxRows = db
      .select()
      .from(syncOutboxTable)
      .where(eq(syncOutboxTable.workspaceId, workspaceId))
      .all()
      .sort(
        (a, b) => (OUTBOX_PUSH_ORDER[a.tableName] ?? 99) - (OUTBOX_PUSH_ORDER[b.tableName] ?? 99),
      );

    const pushResult = await runOutboxPushWithTransport({
      mutations: outboxRows.map((r) => ({
        mutationId: r.mutationId,
        workspaceId: r.workspaceId,
        tableName: r.tableName as SyncOutboxMutation['tableName'],
        recordId: r.recordId,
        operation: r.operation as 'upsert' | 'soft_delete',
        payloadJson: r.payloadJson,
        createdAt: r.createdAt,
        retryCount: r.retryCount,
        lastError: r.lastError,
      })),
      transport,
      onMutationAcked: (mutationId) => {
        db.delete(syncOutboxTable).where(eq(syncOutboxTable.mutationId, mutationId)).run();
      },
      onMutationFailed: (mutationId, errorMessage, retryCount) => {
        db.update(syncOutboxTable)
          .set({ lastError: errorMessage, retryCount })
          .where(eq(syncOutboxTable.mutationId, mutationId))
          .run();
      },
    });

    const cursorRow = db
      .select()
      .from(syncCursorsTable)
      .where(eq(syncCursorsTable.workspaceId, workspaceId))
      .get();
    const sinceIso = cursorRow?.lastPulledAt ?? '1970-01-01T00:00:00.000Z';
    let maxUpdatedAt = sinceIso;
    const missingRemoteTables: string[] = [];

    for (const tableName of SYNC_TABLES) {
      let rows: Record<string, unknown>[];
      try {
        rows = await transport.fetchDelta(tableName, workspaceId, sinceIso);
      } catch (fetchErr) {
        if (OPTIONAL_EXTENSION_TABLES.has(tableName) && isMissingRemoteTableError(fetchErr)) {
          missingRemoteTables.push(tableName);
          continue;
        }
        throw fetchErr;
      }
      if (rows.length === 0) continue;

      sqlite.withTransactionSync(() => {
        for (const rawSnake of rows) {
          const camel = normalizeIncomingCamelRecord(tableName, mapRecordToCamelCase(rawSnake));
          const id = String(camel.id ?? '');
          const incomingMeta = {
            updatedAt: String(camel.updatedAt ?? ''),
            updatedByDeviceId: String(camel.updatedByDeviceId ?? 'server'),
          };
          if (incomingMeta.updatedAt > maxUpdatedAt) {
            maxUpdatedAt = incomingMeta.updatedAt;
          }

          if (tableName === 'workspaces') {
            const existing = db
              .select()
              .from(workspacesTable)
              .where(eq(workspacesTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof workspacesTable.$inferInsert;
              if (existing)
                db.update(workspacesTable).set(record).where(eq(workspacesTable.id, id)).run();
              else db.insert(workspacesTable).values(record).run();
            }
          } else if (tableName === 'wallet_groups') {
            const existing = db
              .select()
              .from(walletGroupsTable)
              .where(eq(walletGroupsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof walletGroupsTable.$inferInsert;
              if (existing)
                db.update(walletGroupsTable).set(record).where(eq(walletGroupsTable.id, id)).run();
              else db.insert(walletGroupsTable).values(record).run();
            }
          } else if (tableName === 'wallets') {
            const existing = db.select().from(walletsTable).where(eq(walletsTable.id, id)).get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof walletsTable.$inferInsert;
              if (existing)
                db.update(walletsTable).set(record).where(eq(walletsTable.id, id)).run();
              else db.insert(walletsTable).values(record).run();
            }
          } else if (tableName === 'categories') {
            const existing = db
              .select()
              .from(categoriesTable)
              .where(eq(categoriesTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof categoriesTable.$inferInsert;
              if (existing)
                db.update(categoriesTable).set(record).where(eq(categoriesTable.id, id)).run();
              else db.insert(categoriesTable).values(record).run();
            }
          } else if (tableName === 'transactions') {
            const existing = db
              .select()
              .from(transactionsTable)
              .where(eq(transactionsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof transactionsTable.$inferInsert;
              if (existing)
                db.update(transactionsTable).set(record).where(eq(transactionsTable.id, id)).run();
              else db.insert(transactionsTable).values(record).run();
            }
          } else if (tableName === 'transaction_splits') {
            const existing = db
              .select()
              .from(transactionSplitsTable)
              .where(eq(transactionSplitsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof transactionSplitsTable.$inferInsert;
              if (existing)
                db.update(transactionSplitsTable)
                  .set(record)
                  .where(eq(transactionSplitsTable.id, id))
                  .run();
              else db.insert(transactionSplitsTable).values(record).run();
            }
          } else if (tableName === 'budgets') {
            const existing = db.select().from(budgetsTable).where(eq(budgetsTable.id, id)).get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof budgetsTable.$inferInsert;
              if (existing)
                db.update(budgetsTable).set(record).where(eq(budgetsTable.id, id)).run();
              else db.insert(budgetsTable).values(record).run();
            }
          } else if (tableName === 'auto_category_rules') {
            const existing = db
              .select()
              .from(autoCategoryRulesTable)
              .where(eq(autoCategoryRulesTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof autoCategoryRulesTable.$inferInsert;
              if (existing)
                db.update(autoCategoryRulesTable)
                  .set(record)
                  .where(eq(autoCategoryRulesTable.id, id))
                  .run();
              else db.insert(autoCategoryRulesTable).values(record).run();
            }
          } else if (tableName === 'debts_receivables') {
            const existing = db
              .select()
              .from(debtsReceivablesTable)
              .where(eq(debtsReceivablesTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof debtsReceivablesTable.$inferInsert;
              if (existing)
                db.update(debtsReceivablesTable)
                  .set(record)
                  .where(eq(debtsReceivablesTable.id, id))
                  .run();
              else db.insert(debtsReceivablesTable).values(record).run();
            }
          } else if (tableName === 'debt_payments') {
            const existing = db
              .select()
              .from(debtPaymentsTable)
              .where(eq(debtPaymentsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof debtPaymentsTable.$inferInsert;
              if (existing)
                db.update(debtPaymentsTable).set(record).where(eq(debtPaymentsTable.id, id)).run();
              else db.insert(debtPaymentsTable).values(record).run();
            }
          } else if (tableName === 'investment_holdings') {
            const existing = db
              .select()
              .from(investmentHoldingsTable)
              .where(eq(investmentHoldingsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof investmentHoldingsTable.$inferInsert;
              if (existing)
                db.update(investmentHoldingsTable)
                  .set(record)
                  .where(eq(investmentHoldingsTable.id, id))
                  .run();
              else db.insert(investmentHoldingsTable).values(record).run();
            }
          } else if (tableName === 'goals') {
            const existing = db.select().from(goalsTable).where(eq(goalsTable.id, id)).get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof goalsTable.$inferInsert;
              if (existing) db.update(goalsTable).set(record).where(eq(goalsTable.id, id)).run();
              else db.insert(goalsTable).values(record).run();
            }
          } else if (tableName === 'bills_subscriptions') {
            const existing = db
              .select()
              .from(billsSubscriptionsTable)
              .where(eq(billsSubscriptionsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof billsSubscriptionsTable.$inferInsert;
              if (existing)
                db.update(billsSubscriptionsTable)
                  .set(record)
                  .where(eq(billsSubscriptionsTable.id, id))
                  .run();
              else db.insert(billsSubscriptionsTable).values(record).run();
            }
          } else if (tableName === 'allocation_pockets') {
            const existing = db
              .select()
              .from(allocationPocketsTable)
              .where(eq(allocationPocketsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof allocationPocketsTable.$inferInsert;
              if (existing)
                db.update(allocationPocketsTable)
                  .set(record)
                  .where(eq(allocationPocketsTable.id, id))
                  .run();
              else db.insert(allocationPocketsTable).values(record).run();
            }
          } else if (tableName === 'couple_loans') {
            const existing = db
              .select()
              .from(coupleLoansTable)
              .where(eq(coupleLoansTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof coupleLoansTable.$inferInsert;
              if (existing)
                db.update(coupleLoansTable).set(record).where(eq(coupleLoansTable.id, id)).run();
              else db.insert(coupleLoansTable).values(record).run();
            }
          } else if (tableName === 'couple_loan_payments') {
            const existing = db
              .select()
              .from(coupleLoanPaymentsTable)
              .where(eq(coupleLoanPaymentsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof coupleLoanPaymentsTable.$inferInsert;
              if (existing)
                db.update(coupleLoanPaymentsTable)
                  .set(record)
                  .where(eq(coupleLoanPaymentsTable.id, id))
                  .run();
              else db.insert(coupleLoanPaymentsTable).values(record).run();
            }
          } else if (tableName === 'credit_card_statements') {
            const existing = db
              .select()
              .from(creditCardStatementsTable)
              .where(eq(creditCardStatementsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof creditCardStatementsTable.$inferInsert;
              if (existing)
                db.update(creditCardStatementsTable)
                  .set(record)
                  .where(eq(creditCardStatementsTable.id, id))
                  .run();
              else db.insert(creditCardStatementsTable).values(record).run();
            }
          } else if (tableName === 'duplicate_dismissals') {
            const existing = db
              .select()
              .from(duplicateDismissalsTable)
              .where(eq(duplicateDismissalsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof duplicateDismissalsTable.$inferInsert;
              if (existing)
                db.update(duplicateDismissalsTable)
                  .set(record)
                  .where(eq(duplicateDismissalsTable.id, id))
                  .run();
              else db.insert(duplicateDismissalsTable).values(record).run();
            }
          } else if (tableName === 'emoney_terminals') {
            const existing = db
              .select()
              .from(emoneyTerminalsTable)
              .where(eq(emoneyTerminalsTable.id, id))
              .get();
            if (shouldAcceptIncomingRecord(existing, incomingMeta)) {
              const record = camel as unknown as typeof emoneyTerminalsTable.$inferInsert;
              if (existing)
                db.update(emoneyTerminalsTable)
                  .set(record)
                  .where(eq(emoneyTerminalsTable.id, id))
                  .run();
              else db.insert(emoneyTerminalsTable).values(record).run();
            }
          }
        }
      });
    }

    mobileRepository.recomputeWorkspaceWalletBalances(workspaceId);

    if (cursorRow) {
      db.update(syncCursorsTable)
        .set({ lastPulledAt: maxUpdatedAt })
        .where(eq(syncCursorsTable.workspaceId, workspaceId))
        .run();
    } else {
      db.insert(syncCursorsTable).values({ workspaceId, lastPulledAt: maxUpdatedAt }).run();
    }

    const remaining = mobileRepository.countPendingOutbox();
    useSyncStore.getState().setPendingOutboxCount(remaining);

    if (pushResult.conflictCount > 0) {
      useSyncStore
        .getState()
        .setSyncStatus(
          'error',
          `${pushResult.conflictCount} perubahan menunggu izin sinkronisasi.`,
        );
    } else if (pushResult.failedCount > 0) {
      useSyncStore
        .getState()
        .setSyncStatus('error', `${pushResult.failedCount} perubahan tertunda jaringan.`);
    } else if (missingRemoteTables.length > 0) {
      useSyncStore
        .getState()
        .setSyncStatus(
          'error',
          `Skema Supabase belum termigrasi (${missingRemoteTables.join(', ')}).`,
        );
    } else {
      useSyncStore.getState().markWorkspaceSynced(workspaceId, new Date().toISOString());
    }
  } catch (err) {
    useSyncStore
      .getState()
      .setSyncStatus('error', err instanceof Error ? err.message : 'Sinkronisasi gagal.');
  }
}

export async function syncAllWorkspacesOnAuthChange(): Promise<{ restoredCloudCount: number }> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    const client = getMobileSupabase();
    if (!client) {
      useSyncStore.getState().setSyncStatus('offline', null);
      return { restoredCloudCount: 0 };
    }

    const user = await getAuthenticatedCloudUser(client);
    if (!user) {
      useSyncStore.getState().setSyncStatus('offline', null);
      return { restoredCloudCount: 0 };
    }

    useSyncStore.getState().setSyncStatus('syncing', null);
    mobileRepository.rebindOfflineUserToAuthenticatedUser(user.id);
    await syncUserProfileWithCloud(client, user);

    const { data: memberRows } = await client
      .from('workspace_members')
      .select('workspace_id, role')
      .eq('user_id', user.id)
      .is('deleted_at', null);

    const cloudMemberships = (
      (memberRows ?? []) as Array<{
        workspace_id: string;
        role: unknown;
      }>
    ).map((m) => ({
      workspace_id: m.workspace_id,
      role: normalizeCloudMemberRole(m.role),
    }));
    let restoredCloudCount = 0;

    if (cloudMemberships.length > 0) {
      const wsIds = cloudMemberships.map((m) => m.workspace_id);
      const { data: cloudWorkspaces } = await client
        .from('workspaces')
        .select('*')
        .in('id', wsIds)
        .is('deleted_at', null);

      const cloudList = (cloudWorkspaces ?? []) as Record<string, unknown>[];
      const cloudIdSet = new Set(cloudList.map((w) => String(w.id)));

      if (cloudList.length > 0) {
        const localWorkspaces = mobileRepository.listWorkspaces();
        for (const localWs of localWorkspaces) {
          if (
            !cloudIdSet.has(localWs.id) &&
            mobileRepository.isWorkspaceEffectivelyEmpty(localWs.id)
          ) {
            mobileRepository.deleteLocalEmptyBootstrapWorkspace(localWs.id);
          }
        }

        const roleByWsId = new Map(cloudMemberships.map((m) => [m.workspace_id, m.role]));
        for (const rawWs of cloudList) {
          const camelWs = mapRecordToCamelCase(
            rawWs,
          ) as unknown as typeof workspacesTable.$inferInsert;
          const role = roleByWsId.get(camelWs.id) ?? 'owner';
          mobileRepository.upsertLocalWorkspaceFromCloud(camelWs, role, user.id);
          restoredCloudCount += 1;
        }
      }
    }

    const finalLocalWorkspaces = mobileRepository.listWorkspaces();
    const roleMap = new Map(cloudMemberships.map((m) => [m.workspace_id, m.role]));
    const mappedSummaries = finalLocalWorkspaces.map((ws) => ({
      id: ws.id,
      name: ws.name,
      type: ws.type as WorkspaceType,
      role: roleMap.get(ws.id) ?? 'owner',
      baseCurrency: ws.baseCurrency,
      paydayDay: ws.paydayDay,
      paydayWeekendShift: ws.paydayWeekendShift as PaydayWeekendShift,
    }));

    const currentActiveId = useSessionStore.getState().activeWorkspaceId;
    const preferredId =
      currentActiveId && mappedSummaries.some((w) => w.id === currentActiveId)
        ? currentActiveId
        : mappedSummaries[0]?.id;

    useSessionStore.getState().setWorkspaces(mappedSummaries, preferredId);

    for (const ws of mappedSummaries) {
      await syncActiveWorkspaceMobile(ws.id);
    }

    useSyncStore.getState().setPendingOutboxCount(mobileRepository.countPendingOutbox());
    return { restoredCloudCount };
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

export function subscribeToWorkspaceRealtime(
  workspaceId: string,
  onRemoteChange: () => void,
): () => void {
  const client = getMobileSupabase();
  if (!client) return () => {};

  const channel: RealtimeChannel = client
    .channel(`workspace:${workspaceId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'transactions',
        filter: `workspace_id=eq.${workspaceId}`,
      },
      () => onRemoteChange(),
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'wallets',
        filter: `workspace_id=eq.${workspaceId}`,
      },
      () => onRemoteChange(),
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
