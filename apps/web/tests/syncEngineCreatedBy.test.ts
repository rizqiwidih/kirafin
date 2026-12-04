import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { USER_ID } = vi.hoisted(() => ({
  USER_ID: '0195a000-0000-7000-8000-00000000aaaa',
}));

vi.mock('../src/lib/supabase/client', () => ({
  createWebBrowserSupabaseClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: USER_ID } } }),
    },
  }),
}));

import { createWebRepository } from '../src/db/repository';
import { KirafinDexieDb } from '../src/db/schema';
import { syncActiveWorkspaceWeb, type WebSyncTransport } from '../src/lib/syncEngine';

const createdDbs: KirafinDexieDb[] = [];

afterEach(async () => {
  while (createdDbs.length > 0) {
    const db = createdDbs.pop();
    if (db) await db.delete();
  }
});

describe('@kirafin/web sync push ownership', () => {
  it('replaces the local-owner sentinel with the authenticated UUID before push', async () => {
    const db = new KirafinDexieDb(`kirafin_created_by_${Math.random().toString(36).slice(2)}`);
    createdDbs.push(db);
    const repo = createWebRepository(db);
    const created = await repo.createWorkspaceWithDefaults({
      name: 'Personal',
      locale: 'en',
      userId: 'local-owner',
    });
    await repo.ensureCreatorMembership({
      workspaceId: created.workspace.id,
      userId: 'local-owner',
      role: 'owner',
    });

    const pushed: Array<{ table: string; payload: Record<string, unknown> }> = [];
    const transport: WebSyncTransport = {
      async upsertRow(tableName, snakePayload) {
        pushed.push({ table: tableName, payload: snakePayload });
        return { ok: true, status: 200 };
      },
      async fetchDelta() {
        return [];
      },
    };

    await syncActiveWorkspaceWeb(created.workspace.id, db, transport);

    expect(pushed.length).toBeGreaterThan(0);
    for (const { payload } of pushed) {
      expect(payload.created_by).not.toBe('local-owner');
      if (payload.created_by !== undefined) {
        expect(payload.created_by).toBe(USER_ID);
      }
    }

    const member = pushed.find((entry) => entry.table === 'workspace_members');
    expect(member?.payload.user_id).toBe(USER_ID);
    expect(await db.syncOutbox.count()).toBe(0);
  });
});
