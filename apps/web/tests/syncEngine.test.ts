import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createWebRepository } from '../src/db/repository';
import { KirafinDexieDb } from '../src/db/schema';
import { syncActiveWorkspaceWeb, type WebSyncTransport } from '../src/lib/syncEngine';

const createdDbs: KirafinDexieDb[] = [];

function createTestRepo() {
  const db = new KirafinDexieDb(`kirafin_sync_test_${Math.random().toString(36).slice(2)}`);
  createdDbs.push(db);
  return { db, repo: createWebRepository(db) };
}

afterEach(async () => {
  while (createdDbs.length > 0) {
    const db = createdDbs.pop();
    if (db) {
      await db.delete();
    }
  }
});

describe('@kirafin/web Dexie sync engine', () => {
  it('returns offline status gracefully when transport is unavailable', async () => {
    const { db, repo } = createTestRepo();
    const created = await repo.createWorkspaceWithDefaults({
      name: 'Personal',
      locale: 'en',
      userId: 'user-1',
      openingBalanceMinor: 500_000,
    });

    const result = await syncActiveWorkspaceWeb(created.workspace.id, db, null);
    expect(result).toEqual({ status: 'offline', conflictCount: 0 });
  });

  it('pushes outbox mutations, merges LWW deltas, ignores stale overwrites, and recomputes wallet balance', async () => {
    const { db, repo } = createTestRepo();
    const created = await repo.createWorkspaceWithDefaults({
      name: 'Family',
      type: 'family',
      locale: 'en',
      userId: 'user-admin',
      openingBalanceMinor: 1_000_000,
    });

    const localTx = await repo.recordTransactionWithOutbox({
      workspaceId: created.workspace.id,
      walletId: created.initialWallet.id,
      type: 'expense',
      amountMinor: 120_000,
      note: 'Local lunch',
      createdBy: 'user-admin',
    });

    const pushedTables: string[] = [];
    const staleTimestamp = '2000-01-01T00:00:00.000Z';
    const newerTimestamp = '2099-01-01T00:00:00.000Z';

    const transport: WebSyncTransport = {
      async upsertRow(tableName) {
        pushedTables.push(tableName);
        return { ok: true, status: 200 };
      },
      async fetchDelta(tableName) {
        if (tableName !== 'transactions') return [];
        return [
          {
            id: localTx.id,
            workspace_id: created.workspace.id,
            wallet_id: created.initialWallet.id,
            type: 'expense',
            amount_minor: 999_999,
            currency: 'IDR',
            occurred_at: localTx.occurredAt,
            note: 'Stale server copy',
            created_by: 'user-admin',
            created_at: staleTimestamp,
            updated_at: staleTimestamp,
            deleted_at: null,
            version: 1,
            updated_by_device_id: 'device-a',
            transfer_group_id: null,
            transfer_direction: null,
            category_id: null,
            source: 'manual',
            needs_review: false,
            merchant_normalized: null,
          },
          {
            id: '01950000-0000-7000-8000-000000000099',
            workspace_id: created.workspace.id,
            wallet_id: created.initialWallet.id,
            type: 'income',
            amount_minor: 250_000,
            currency: 'IDR',
            occurred_at: newerTimestamp,
            note: 'Remote income',
            created_by: 'user-partner',
            created_at: newerTimestamp,
            updated_at: newerTimestamp,
            deleted_at: null,
            version: 1,
            updated_by_device_id: 'device-partner',
            transfer_group_id: null,
            transfer_direction: null,
            category_id: null,
            source: 'manual',
            needs_review: false,
            merchant_normalized: null,
          },
        ];
      },
    };

    const result = await syncActiveWorkspaceWeb(created.workspace.id, db, transport);
    expect(result).toEqual({ status: 'synced', conflictCount: 0 });
    expect(pushedTables).toContain('transactions');

    const remainingOutbox = await db.syncOutbox
      .where('workspaceId')
      .equals(created.workspace.id)
      .count();
    expect(remainingOutbox).toBe(0);

    const updatedLocalTx = await db.transactions.get(localTx.id);
    expect(updatedLocalTx?.note).toBe('Local lunch');

    const updatedWallet = await db.wallets.get(created.initialWallet.id);
    // 1,000,000 opening - 120,000 local expense + 250,000 remote income = 1,130,000
    expect(updatedWallet?.cachedBalanceMinor).toBe(1_130_000);
  });

  it('isolates 403 RLS conflict mutations without blocking remaining outbox items', async () => {
    const { db, repo } = createTestRepo();
    const created = await repo.createWorkspaceWithDefaults({
      name: 'Family',
      type: 'family',
      locale: 'en',
      userId: 'user-child',
      openingBalanceMinor: 200_000,
    });

    const tx = await repo.recordTransactionWithOutbox({
      workspaceId: created.workspace.id,
      walletId: created.initialWallet.id,
      type: 'expense',
      amountMinor: 50_000,
      note: 'Blocked write',
      createdBy: 'user-child',
    });

    const transport: WebSyncTransport = {
      async upsertRow(tableName, payload) {
        if (tableName === 'transactions' && payload.id === tx.id) {
          return { ok: false, status: 403, errorMessage: 'RLS role violation' };
        }
        return { ok: true, status: 200 };
      },
      async fetchDelta() {
        return [];
      },
    };

    const result = await syncActiveWorkspaceWeb(created.workspace.id, db, transport);
    expect(result).toEqual({ status: 'error', conflictCount: 1 });

    const remaining = await db.syncOutbox
      .where('workspaceId')
      .equals(created.workspace.id)
      .toArray();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.lastError).toBe('RLS role violation');
  });
});
