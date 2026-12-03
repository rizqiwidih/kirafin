import 'fake-indexeddb/auto';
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

  it('enforces child wallet assignment isolation in local queries', async () => {
    const { db, repo } = createTestRepo();
    const { workspace, initialWallet } = await repo.createWorkspaceWithDefaults({
      name: 'Family',
      type: 'family',
      locale: 'id',
      userId: 'admin-1',
      openingBalanceMinor: 5_000_000,
    });

    const allowanceWallet = await repo.createWallet({
      workspaceId: workspace.id,
      name: 'Uang Jajan',
      type: 'e_wallet',
      openingBalanceMinor: 250_000,
    });

    await db.childWalletAssignments.put({
      compositeId: `${workspace.id}:child-1:${allowanceWallet.id}`,
      workspaceId: workspace.id,
      userId: 'child-1',
      walletId: allowanceWallet.id,
      assignedBy: 'admin-1',
      createdAt: new Date().toISOString(),
    });

    await repo.recordTransactionWithOutbox({
      workspaceId: workspace.id,
      walletId: initialWallet.id,
      type: 'expense',
      amountMinor: 500_000,
      createdBy: 'admin-1',
    });
    await repo.recordTransactionWithOutbox({
      workspaceId: workspace.id,
      walletId: allowanceWallet.id,
      type: 'expense',
      amountMinor: 25_000,
      createdBy: 'child-1',
    });

    const childWallets = await repo.listWallets({
      workspaceId: workspace.id,
      role: 'child',
      userId: 'child-1',
    });
    expect(childWallets.map((w) => w.id)).toEqual([allowanceWallet.id]);

    const childTxs = await repo.listTransactions({
      workspaceId: workspace.id,
      role: 'child',
      userId: 'child-1',
    });
    expect(childTxs).toHaveLength(1);
    expect(childTxs[0]?.walletId).toBe(allowanceWallet.id);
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
