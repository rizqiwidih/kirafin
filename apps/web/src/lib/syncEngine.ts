import {
  mapRecordToCamelCase,
  mapRecordToSnakeCase,
  recomputeWalletBalance,
  shouldAcceptIncomingRecord,
} from '@kirafin/core';
import { getWebDb, type KirafinDexieDb } from '../db/schema';
import { createWebBrowserSupabaseClient } from './supabase/client';

export interface WebSyncTransport {
  upsertRow: (
    tableName: string,
    snakePayload: Record<string, unknown>,
  ) => Promise<{ ok: boolean; status: number; errorMessage?: string }>;
  fetchDelta: (
    tableName: string,
    workspaceId: string,
    sinceIso: string,
  ) => Promise<Record<string, unknown>[]>;
}

const SYNC_TABLES = [
  'workspaces',
  'wallet_groups',
  'wallets',
  'categories',
  'transactions',
  'budgets',
  'auto_category_rules',
  'debts_receivables',
  'couple_loans',
  'couple_loan_payments',
  'credit_card_statements',
  'duplicate_dismissals',
  'emoney_terminals',
] as const;

const UPSERT_CONFLICT_TARGETS: Record<string, string> = {
  workspace_members: 'workspace_id,user_id',
  credit_card_statements: 'wallet_id,cycle_key',
  duplicate_dismissals: 'workspace_id,signature',
  emoney_terminals: 'workspace_id,terminal_id',
};

export function createWebSupabaseTransport(): WebSyncTransport | null {
  const client = createWebBrowserSupabaseClient();
  if (!client) return null;

  return {
    async upsertRow(tableName, snakePayload) {
      const conflictTarget = UPSERT_CONFLICT_TARGETS[tableName] ?? 'id';
      const { error, status } = await client
        .from(tableName)
        .upsert(snakePayload, { onConflict: conflictTarget });
      if (!error) return { ok: true, status: status || 200 };
      return { ok: false, status: status || 500, errorMessage: error.message };
    },
    async fetchDelta(tableName, workspaceId, sinceIso) {
      const filterCol = tableName === 'workspaces' ? 'id' : 'workspace_id';
      const { data, error } = await client
        .from(tableName)
        .select('*')
        .eq(filterCol, workspaceId)
        .gt('updated_at', sinceIso)
        .order('updated_at', { ascending: true })
        .limit(500);
      if (error || !data) return [];
      return data as Record<string, unknown>[];
    },
  };
}

export async function syncActiveWorkspaceWeb(
  workspaceId: string,
  db: KirafinDexieDb = getWebDb(),
  customTransport?: WebSyncTransport | null,
): Promise<{ status: 'synced' | 'offline' | 'error'; conflictCount: number }> {
  const transport = customTransport === undefined ? createWebSupabaseTransport() : customTransport;
  if (!transport) {
    return { status: 'offline', conflictCount: 0 };
  }

  let conflictCount = 0;
  const outbox = await db.syncOutbox.where('workspaceId').equals(workspaceId).toArray();

  for (const mutation of outbox) {
    const payload = JSON.parse(mutation.payloadJson) as Record<string, unknown>;
    const snakePayload = mapRecordToSnakeCase(payload);
    const res = await transport.upsertRow(mutation.tableName, snakePayload);

    if (res.ok) {
      await db.syncOutbox.delete(mutation.mutationId);
    } else {
      if (res.status === 403 || res.status === 401 || res.status === 409) {
        conflictCount += 1;
      }
      await db.syncOutbox.update(mutation.mutationId, {
        retryCount: mutation.retryCount + 1,
        lastError: res.errorMessage ?? `Sync error (${res.status})`,
      });
    }
  }

  const cursor = await db.syncCursors.get(workspaceId);
  const sinceIso = cursor?.lastPulledAt ?? '1970-01-01T00:00:00.000Z';
  let maxUpdatedAt = sinceIso;

  for (const tableName of SYNC_TABLES) {
    const rows = await transport.fetchDelta(tableName, workspaceId, sinceIso);
    if (rows.length === 0) continue;

    for (const raw of rows) {
      const camel = mapRecordToCamelCase(raw);
      const id = String(camel.id ?? '');
      const meta = {
        updatedAt: String(camel.updatedAt ?? ''),
        updatedByDeviceId: String(camel.updatedByDeviceId ?? 'server'),
      };
      if (meta.updatedAt > maxUpdatedAt) {
        maxUpdatedAt = meta.updatedAt;
      }

      if (tableName === 'workspaces') {
        const existing = await db.workspaces.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.workspaces.put(camel as never);
        }
      } else if (tableName === 'wallet_groups') {
        const existing = await db.walletGroups.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.walletGroups.put(camel as never);
        }
      } else if (tableName === 'wallets') {
        const existing = await db.wallets.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.wallets.put(camel as never);
        }
      } else if (tableName === 'categories') {
        const existing = await db.categories.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.categories.put(camel as never);
        }
      } else if (tableName === 'transactions') {
        const existing = await db.transactions.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.transactions.put(camel as never);
        }
      } else if (tableName === 'budgets') {
        const existing = await db.budgets.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.budgets.put(camel as never);
        }
      } else if (tableName === 'auto_category_rules') {
        const existing = await db.autoCategoryRules.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.autoCategoryRules.put(camel as never);
        }
      } else if (tableName === 'debts_receivables') {
        const existing = await db.debtsReceivables.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.debtsReceivables.put(camel as never);
        }
      } else if (tableName === 'couple_loans') {
        const existing = await db.coupleLoans.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.coupleLoans.put(camel as never);
        }
      } else if (tableName === 'couple_loan_payments') {
        const existing = await db.coupleLoanPayments.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.coupleLoanPayments.put(camel as never);
        }
      } else if (tableName === 'credit_card_statements') {
        const existing = await db.creditCardStatements.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.creditCardStatements.put(camel as never);
        }
      } else if (tableName === 'duplicate_dismissals') {
        const existing = await db.duplicateDismissals.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.duplicateDismissals.put(camel as never);
        }
      } else if (tableName === 'emoney_terminals') {
        const existing = await db.emoneyTerminals.get(id);
        if (shouldAcceptIncomingRecord(existing, meta)) {
          await db.emoneyTerminals.put(camel as never);
        }
      }
    }
  }

  // Recompute derived wallet balances after delta pulls (ADR-03 / KI-08).
  const wallets = await db.wallets.where('workspaceId').equals(workspaceId).toArray();
  const txs = await db.transactions.where('workspaceId').equals(workspaceId).toArray();
  const repayments = await db.debtPayments.where('workspaceId').equals(workspaceId).toArray();
  const debts = await db.debtsReceivables.where('workspaceId').equals(workspaceId).toArray();
  const debtMap = new Map(debts.map((d) => [d.id, d.kind]));

  for (const w of wallets) {
    const nextBalance = recomputeWalletBalance({
      walletId: w.id,
      openingBalanceMinor: w.openingBalanceMinor,
      transactions: txs,
      debtRepayments: repayments.map((p) => ({
        walletId: p.walletId,
        kind: debtMap.get(p.debtId) ?? 'receivable',
        amountMinor: p.amountMinor,
        deletedAt: p.deletedAt,
      })),
    });
    await db.wallets.update(w.id, { cachedBalanceMinor: nextBalance });
  }

  await db.syncCursors.put({ workspaceId, lastPulledAt: maxUpdatedAt });
  return { status: conflictCount > 0 ? 'error' : 'synced', conflictCount };
}

export function subscribeToWorkspaceRealtimeWeb(
  workspaceId: string,
  onRemoteChange: () => void,
): () => void {
  const client = createWebBrowserSupabaseClient();
  if (!client) return () => {};

  const channel = client
    .channel(`web:workspace:${workspaceId}`)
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
