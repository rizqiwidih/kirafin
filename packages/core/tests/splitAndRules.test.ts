import { describe, expect, it } from 'vitest';
import {
  buildDefaultCategorySeeds,
  buildSplitBillPlan,
  isSafeUserRegex,
  matchAutoCategoryRule,
  SyncOutboxMutationSchema,
  TransactionEntitySchema,
  validateTransactionSplits,
  WorkspaceEntitySchema,
} from '../src/index';

describe('planning/splitEngine', () => {
  it('validates split transaction sums strictly against parent amount', () => {
    expect(
      validateTransactionSplits(100_000, [
        { categoryId: 'cat-1', amountMinor: 65_000 },
        { categoryId: 'cat-2', amountMinor: 35_000 },
      ]),
    ).toEqual({ valid: true, totalMinor: 100_000 });

    const mismatch = validateTransactionSplits(100_000, [
      { categoryId: 'cat-1', amountMinor: 60_000 },
      { categoryId: 'cat-2', amountMinor: 35_000 },
    ]);
    expect(mismatch.valid).toBe(false);
    expect(validateTransactionSplits(0, [{ categoryId: 'c1', amountMinor: 1 }]).valid).toBe(false);
    expect(validateTransactionSplits(100, [{ categoryId: 'c1', amountMinor: 100 }]).valid).toBe(
      false,
    );
    expect(
      validateTransactionSplits(100, [
        { categoryId: 'c1', amountMinor: 0 },
        { categoryId: 'c2', amountMinor: 100 },
      ]).valid,
    ).toBe(false);
  });

  it('builds split bill plans for equal, exact, and percentage modes', () => {
    const equalPlan = buildSplitBillPlan({
      totalBillMinor: 100_000,
      mode: 'equal',
      participants: [
        { id: 'p1', name: 'Me', isPayer: true },
        { id: 'p2', name: 'Andi' },
        { id: 'p3', name: 'Sinta' },
      ],
    });
    expect(equalPlan.payerExpenseMinor).toBe(33_334);
    expect(equalPlan.advanceMinor).toBe(66_666);
    expect(equalPlan.receivables).toEqual([
      { participantId: 'p2', personName: 'Andi', amountMinor: 33_333 },
      { participantId: 'p3', personName: 'Sinta', amountMinor: 33_333 },
    ]);

    const exactPlan = buildSplitBillPlan({
      totalBillMinor: 150_000,
      mode: 'exact',
      participants: [
        { id: 'p1', name: 'Me', isPayer: true, exactAmountMinor: 50_000 },
        { id: 'p2', name: 'Andi', exactAmountMinor: 100_000 },
      ],
    });
    expect(exactPlan.payerExpenseMinor).toBe(50_000);
    expect(exactPlan.advanceMinor).toBe(100_000);

    const pctPlan = buildSplitBillPlan({
      totalBillMinor: 200_000,
      mode: 'percentage',
      participants: [
        { id: 'p1', name: 'Me', isPayer: true, percentageBps: 5000 },
        { id: 'p2', name: 'Budi', percentageBps: 5000 },
      ],
    });
    expect(pctPlan.payerExpenseMinor).toBe(100_000);
    expect(pctPlan.receivables[0]?.amountMinor).toBe(100_000);

    expect(() =>
      buildSplitBillPlan({
        totalBillMinor: 0,
        mode: 'equal',
        participants: [
          { id: 'p1', name: 'Me', isPayer: true },
          { id: 'p2', name: 'Andi' },
        ],
      }),
    ).toThrow(RangeError);
    expect(() =>
      buildSplitBillPlan({
        totalBillMinor: 100,
        mode: 'equal',
        participants: [{ id: 'p1', name: 'Me', isPayer: true }],
      }),
    ).toThrow(RangeError);
    expect(() =>
      buildSplitBillPlan({
        totalBillMinor: 100,
        mode: 'equal',
        participants: [
          { id: 'p1', name: 'Me' },
          { id: 'p2', name: 'Andi' },
        ],
      }),
    ).toThrow();
    expect(() =>
      buildSplitBillPlan({
        totalBillMinor: 100,
        mode: 'exact',
        participants: [
          { id: 'p1', name: 'Me', isPayer: true, exactAmountMinor: 40 },
          { id: 'p2', name: 'Andi', exactAmountMinor: 40 },
        ],
      }),
    ).toThrow();
    expect(() =>
      buildSplitBillPlan({
        totalBillMinor: 100,
        mode: 'percentage',
        participants: [
          { id: 'p1', name: 'Me', isPayer: true, percentageBps: 4000 },
          { id: 'p2', name: 'Andi', percentageBps: 4000 },
        ],
      }),
    ).toThrow();
  });
});

describe('rules/autoCategory', () => {
  it('matches contains and safe regex rules by priority and hit count while blocking ReDoS', () => {
    expect(isSafeUserRegex('(a+)+')).toBe(false);
    expect(isSafeUserRegex('[unclosed')).toBe(false);
    expect(isSafeUserRegex('^GRAB.*FOOD$')).toBe(true);

    expect(matchAutoCategoryRule('   ', [])).toBeNull();

    const matched = matchAutoCategoryRule('GRAB*TRANSPORT JAKARTA', [
      {
        id: 'r-bad-regex',
        pattern: '(a+)+',
        matchType: 'regex',
        categoryId: 'cat-bad',
        priority: 1,
        hitCount: 99,
        isEnabled: true,
      },
      {
        id: 'r1',
        pattern: 'grab',
        matchType: 'contains',
        categoryId: 'cat-transport',
        priority: 10,
        hitCount: 5,
        isEnabled: true,
      },
      {
        id: 'r2',
        pattern: '^GRAB\\*TRANSPORT',
        matchType: 'regex',
        categoryId: 'cat-specific',
        priority: 5,
        hitCount: 1,
        isEnabled: true,
      },
    ]);

    expect(matched).toEqual({ ruleId: 'r2', categoryId: 'cat-specific' });

    const hitTieBreak = matchAutoCategoryRule('kopi kenangan', [
      {
        id: 'r-low-hit',
        pattern: 'kopi',
        matchType: 'contains',
        categoryId: 'cat-a',
        priority: 10,
        hitCount: 2,
        isEnabled: true,
      },
      {
        id: 'r-high-hit',
        pattern: 'kenangan',
        matchType: 'contains',
        categoryId: 'cat-b',
        priority: 10,
        hitCount: 12,
        isEnabled: true,
      },
    ]);
    expect(hitTieBreak).toEqual({ ruleId: 'r-high-hit', categoryId: 'cat-b' });
    expect(matchAutoCategoryRule('unknown merchant', [])).toBeNull();
  });
});

describe('schemas & default system categories', () => {
  it('validates WorkspaceEntitySchema 50/30/20 sum and TransactionEntitySchema', () => {
    const validWs = WorkspaceEntitySchema.parse({
      id: '0195a000-0000-7000-8000-000000000001',
      name: 'Personal',
      type: 'personal',
      createdBy: 'user-1',
      createdAt: '2026-12-03T05:00:00Z',
      updatedAt: '2026-12-03T05:00:00Z',
    });
    expect(validWs.baseCurrency).toBe('IDR');

    expect(() =>
      WorkspaceEntitySchema.parse({
        id: '0195a000-0000-7000-8000-000000000001',
        name: 'Bad Budget',
        budgetNeedsPct: 60,
        budgetWantsPct: 30,
        budgetSavingsPct: 20,
        createdBy: 'user-1',
        createdAt: '2026-12-03T05:00:00Z',
        updatedAt: '2026-12-03T05:00:00Z',
      }),
    ).toThrow();

    const tx = TransactionEntitySchema.parse({
      id: '0195a000-0000-7000-8000-000000000002',
      workspaceId: validWs.id,
      walletId: '0195a000-0000-7000-8000-000000000003',
      type: 'expense',
      amountMinor: 45_000,
      baseAmountMinor: 45_000,
      occurredAt: '2026-12-03T05:00:00Z',
      createdBy: 'user-1',
      createdAt: '2026-12-03T05:00:00Z',
      updatedAt: '2026-12-03T05:00:00Z',
    });
    expect(tx.amountMinor).toBe(45_000);

    const outbox = SyncOutboxMutationSchema.parse({
      mutationId: '0195a000-0000-7000-8000-000000000004',
      workspaceId: validWs.id,
      tableName: 'transactions',
      recordId: tx.id,
      operation: 'upsert',
      payloadJson: JSON.stringify(tx),
      createdAt: '2026-12-03T05:00:00Z',
    });
    expect(outbox.retryCount).toBe(0);
  });

  it('builds bilingual Indonesian and English default categories across Needs, Wants, Savings, Income', () => {
    let seq = 0;
    const idSeeds = buildDefaultCategorySeeds({
      workspaceId: '0195a000-0000-7000-8000-000000000001',
      locale: 'id',
      nowIso: '2026-12-03T05:00:00Z',
      generateId: () => `id-${++seq}`,
    });
    const enSeeds = buildDefaultCategorySeeds({
      workspaceId: '0195a000-0000-7000-8000-000000000001',
      locale: 'en',
      nowIso: '2026-12-03T05:00:00Z',
      generateId: () => `en-${++seq}`,
    });

    expect(idSeeds.length).toBe(enSeeds.length);
    expect(idSeeds.some((c) => c.budgetBucket === 'needs')).toBe(true);
    expect(idSeeds.some((c) => c.budgetBucket === 'wants')).toBe(true);
    expect(idSeeds.some((c) => c.budgetBucket === 'savings')).toBe(true);
    expect(idSeeds.some((c) => c.txKind === 'income')).toBe(true);
  });
});
