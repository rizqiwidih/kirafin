import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { createWebRepository } from '../src/db/repository';
import { KirafinDexieDb } from '../src/db/schema';

const createdDbs: KirafinDexieDb[] = [];

function createTestRepo() {
  const db = new KirafinDexieDb(`kirafin_test_${Math.random().toString(36).slice(2)}`);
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

describe('@kirafin/web Dexie offline repository', () => {
  it('seeds workspace, opening wallet, and Indonesian/English default categories with outbox entries', async () => {
    const { db, repo } = createTestRepo();
    const created = await repo.createWorkspaceWithDefaults({
      name: 'Personal',
      locale: 'id',
      userId: 'user-1',
      openingBalanceMinor: 1_000_000,
    });

    expect(created.categories.length).toBeGreaterThanOrEqual(10);
    expect(await db.syncOutbox.count()).toBe(2 + created.categories.length);
  });

  it('records transactions atomically with outbox, split bills, and quick reconciliation', async () => {
    const { db, repo } = createTestRepo();
    const { workspace, initialWallet, categories } = await repo.createWorkspaceWithDefaults({
      name: 'Personal',
      locale: 'en',
      userId: 'user-1',
      openingBalanceMinor: 1_000_000,
    });

    const foodCat = categories[0]?.id ?? null;
    await repo.recordTransactionWithOutbox({
      workspaceId: workspace.id,
      walletId: initialWallet.id,
      categoryId: foodCat,
      type: 'expense',
      amountMinor: 100_000,
      createdBy: 'user-1',
    });

    let updatedWallet = await db.wallets.get(initialWallet.id);
    expect(updatedWallet?.cachedBalanceMinor).toBe(900_000);

    await repo.recordSplitBillWithOutbox({
      workspaceId: workspace.id,
      walletId: initialWallet.id,
      categoryId: foodCat,
      totalBillMinor: 300_000,
      mode: 'equal',
      participants: [
        { id: 'me', name: 'Me', isPayer: true },
        { id: 'a', name: 'Andi' },
        { id: 'b', name: 'Sinta' },
      ],
      createdBy: 'user-1',
    });

    updatedWallet = await db.wallets.get(initialWallet.id);
    expect(updatedWallet?.cachedBalanceMinor).toBe(600_000);
    expect(await db.debtsReceivables.count()).toBe(2);

    await repo.reconcileWalletBalanceWithOutbox({
      workspaceId: workspace.id,
      walletId: initialWallet.id,
      actualPhysicalBalanceMinor: 585_000,
      createdBy: 'user-1',
    });
    updatedWallet = await db.wallets.get(initialWallet.id);
    expect(updatedWallet?.cachedBalanceMinor).toBe(585_000);
  });

  it('migrates stored roles to owner and member', async () => {
    const dbName = `kirafin_role_migration_${Math.random().toString(36).slice(2)}`;
    const legacy = new Dexie(dbName);
    legacy.version(2).stores({
      workspaceMembers: 'id, workspaceId, [workspaceId+userId]',
    });
    await legacy.open();
    await legacy.table('workspaceMembers').bulkPut([
      {
        id: '1',
        workspaceId: 'w',
        userId: 'u1',
        role: 'admin',
        joinedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        deletedAt: null,
      },
      {
        id: '2',
        workspaceId: 'w',
        userId: 'u2',
        role: 'child',
        joinedAt: '2026-01-02T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
        deletedAt: null,
      },
    ]);
    await legacy.close();

    const upgraded = new KirafinDexieDb(dbName);
    await upgraded.open();
    const roles = (await upgraded.workspaceMembers.toArray()).map((member) => member.role).sort();
    expect(roles).toEqual(['member', 'owner']);
    await upgraded.close();
    await Dexie.delete(dbName);
  });

  it('persists wallet groups, local card media, soft-deletes transactions cleanly, and wipes local media on sign-out', async () => {
    const { db, repo } = createTestRepo();
    const { workspace, initialWallet, categories } = await repo.createWorkspaceWithDefaults({
      name: 'Personal',
      locale: 'id',
      userId: 'user-1',
      openingBalanceMinor: 500_000,
    });

    const group = await repo.upsertWalletGroupWithOutbox({
      workspaceId: workspace.id,
      name: 'Daily Cards',
    });
    const paylater = await repo.createWallet({
      workspaceId: workspace.id,
      walletGroupId: group.id,
      name: 'Kredivo',
      type: 'paylater',
      openingBalanceMinor: -100_000,
    });
    expect(paylater.includeInTotalBalance).toBe(false);

    await repo.upsertWalletLocalMedia({
      walletId: initialWallet.id,
      cardImageUri: 'data:image/jpeg;base64,AAA',
      logoImageUri: 'data:image/jpeg;base64,BBB',
      computedLuminance: 0.4,
    });
    expect(Object.keys(await repo.listWalletLocalMediaMap())).toContain(initialWallet.id);

    const tx = await repo.recordTransactionWithOutbox({
      workspaceId: workspace.id,
      walletId: initialWallet.id,
      categoryId: categories[0]?.id ?? null,
      type: 'expense',
      amountMinor: 50_000,
      createdBy: 'user-1',
    });
    expect((await db.wallets.get(initialWallet.id))?.cachedBalanceMinor).toBe(450_000);

    await repo.softDeleteTransactionWithOutbox({
      workspaceId: workspace.id,
      transactionId: tx.id,
    });
    expect((await db.wallets.get(initialWallet.id))?.cachedBalanceMinor).toBe(500_000);

    await repo.clearAllLocalWorkspaceData();
    expect(await db.walletLocalMedia.count()).toBe(0);
    expect(await db.walletGroups.count()).toBe(0);
    expect(await db.wallets.count()).toBe(0);
  });
});
