import {
  mapRecordToCamelCase,
  type SyncOutboxMutation,
  shouldAcceptIncomingRecord,
} from '@kirafin/core';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { eq } from 'drizzle-orm';
import { getMobileDb, getMobileSqlite } from '../db/client';
import { mobileRepository } from '../db/repository';
import {
  autoCategoryRulesTable,
  budgetsTable,
  categoriesTable,
  debtsReceivablesTable,
  syncCursorsTable,
  syncOutboxTable,
  transactionsTable,
  walletGroupsTable,
  walletsTable,
  workspacesTable,
} from '../db/schema';
import { useSyncStore } from '../stores';
import {
  type PushOutboxResult,
  runOutboxPushWithTransport,
  type SyncTransport,
} from './outboxPush';
import { getMobileSupabase } from './supabase';

export { type PushOutboxResult, runOutboxPushWithTransport, type SyncTransport };

const SYNC_TABLES = [
  'workspaces',
  'wallet_groups',
  'wallets',
  'categories',
  'transactions',
  'budgets',
  'auto_category_rules',
  'debts_receivables',
] as const;

export function createSupabaseRestTransport(): SyncTransport | null {
  const client = getMobileSupabase();
  if (!client) return null;

  return {
    async upsertRow(tableName, snakePayload) {
      const { error, status } = await client
        .from(tableName)
        .upsert(snakePayload, { onConflict: 'id' });
      if (!error) return { ok: true, status: status || 200 };
      return { ok: false, status: status || 500, errorMessage: error.message };
    },
    async fetchDelta(tableName, workspaceId, sinceIso) {
      const col = tableName === 'workspaces' ? 'id' : 'workspace_id';
      const { data, error } = await client
        .from(tableName)
        .select('*')
        .eq(col, workspaceId)
        .gt('updated_at', sinceIso)
        .order('updated_at', { ascending: true })
        .limit(500);
      if (error || !data) {
        return [];
      }
      return data as Record<string, unknown>[];
    },
  };
}

export async function syncActiveWorkspaceMobile(workspaceId: string): Promise<void> {
  const transport = createSupabaseRestTransport();
  if (!transport) {
    useSyncStore.getState().setSyncStatus('offline', null);
    return;
  }

  const db = getMobileDb();
  const sqlite = getMobileSqlite();
  useSyncStore.getState().setSyncStatus('syncing', null);

  try {
    const outboxRows = db
      .select()
      .from(syncOutboxTable)
      .where(eq(syncOutboxTable.workspaceId, workspaceId))
      .all();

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

    for (const tableName of SYNC_TABLES) {
      const rows = await transport.fetchDelta(tableName, workspaceId, sinceIso);
      if (rows.length === 0) continue;

      sqlite.withTransactionSync(() => {
        for (const rawSnake of rows) {
          const camel = mapRecordToCamelCase(rawSnake);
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

    const remaining = db
      .select()
      .from(syncOutboxTable)
      .where(eq(syncOutboxTable.workspaceId, workspaceId))
      .all().length;
    useSyncStore.getState().setPendingOutboxCount(remaining);

    if (pushResult.conflictCount > 0) {
      useSyncStore
        .getState()
        .setSyncStatus('error', `${pushResult.conflictCount} sync conflict needs review.`);
    } else {
      useSyncStore.getState().markWorkspaceSynced(workspaceId, new Date().toISOString());
    }
  } catch (err) {
    useSyncStore
      .getState()
      .setSyncStatus('error', err instanceof Error ? err.message : 'Sync failed.');
  }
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
