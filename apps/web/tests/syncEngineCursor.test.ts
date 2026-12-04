import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createWebRepository } from '../src/db/repository';
import { KirafinDexieDb } from '../src/db/schema';
import { syncActiveWorkspaceWeb, type WebSyncTransport } from '../src/lib/syncEngine';

const createdDbs: KirafinDexieDb[] = [];

afterEach(async () => {
  while (createdDbs.length > 0) {
    const db = createdDbs.pop();
    if (db) {
      await db.delete();
    }
  }
});

describe('@kirafin/web sync cursor safety', () => {
  it('does not advance the pull cursor when a table fetch fails', async () => {
    const db = new KirafinDexieDb(`kirafin_cursor_test_${Math.random().toString(36).slice(2)}`);
    createdDbs.push(db);
    const repo = createWebRepository(db);
    const created = await repo.createWorkspaceWithDefaults({
      name: 'Personal',
      locale: 'en',
      userId: 'user-1',
      openingBalanceMinor: 500_000,
    });

    const transport: WebSyncTransport = {
      async upsertRow() {
        return { ok: true, status: 200 };
      },
      async fetchDelta(tableName) {
        if (tableName === 'transactions') {
          throw new Error('network down');
        }
        return [];
      },
    };

    const result = await syncActiveWorkspaceWeb(created.workspace.id, db, transport);

    expect(result.status).toBe('error');
    expect(await db.syncCursors.get(created.workspace.id)).toBeUndefined();
  });
});
