# SAVVR Parity Features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the consumer features SAVVR has and Kirafin lacks: couple loans, card statements, duplicate dismissal, category merge, terminal mapping, avatars, a streak screen, and legal/help.

**Architecture:** Each feature lands as one migration, one deterministic `packages/core` engine with unit tests, local SQLite/Dexie mirroring with outbox support, then one mobile screen and its web equivalent. Existing ledger math and sync stay untouched; new records are additive and soft-deletable.

**Tech Stack:** Supabase PostgreSQL, TypeScript, Zod, Drizzle SQLite, Dexie, Vitest, Expo Router, Next.js.

**Spec:** `docs/superpowers/specs/2026-12-04-savvr-parity-design.md`

## Global Constraints

- Money is integer minor units; no floats.
- UUIDv7 primary keys; every synced table carries `updated_at`, `deleted_at`, `version`, `updated_by_device_id`.
- New tables enable RLS and grant owner/member per the foundation plan.
- Local schema version increments once per task in order: version 7 loans, 8 statements, 9 dismissals, 10 merge, 11 terminals, 12 avatar. Each registers its migration and outbox table entry; the couple-view task adds no table and no version.
- Screen copy follows Kirafin rules: no em dash, no buzzwords, masked balances by default.
- Couple loans are tracking-only: no wallet balance change, excluded from net worth and health score.
- Statement minimum due is 5% of the statement with a Rp50,000 floor, capped at the statement.
- No SAVVR source or copy is reused.

## Review Focus

- A couple loan paid twice on two devices: idempotent payment ids prevent double counting.
- A loan linked to a wallet transfer: the tracker stays a tracker and never changes a balance.
- Statement generation across a month-end closing day (31st in February): the cycle clamps instead of skipping.
- Merging a category that is referenced by a budget, rule, and split: every reference moves and none is orphaned.
- A dismissed duplicate that later changes amount: the dismissal signature no longer matches and the suggestion returns.

---

### Task 1: Couple loans

**Files:**
- Create: `supabase/migrations/20261204000011_010_couple_loans.sql`
- Create: `packages/core/src/planning/coupleLoans.ts`
- Modify: `packages/core/src/index.ts`
- Modify: `packages/core/src/schemas/entities.ts`
- Create: `packages/core/tests/coupleLoans.test.ts`
- Modify: `apps/mobile/src/db/migrations.ts` (version 7), `schema.ts`, `repository.ts`
- Modify: `apps/web/src/db/schema.ts` (version 7), `repository.ts`
- Create: `apps/mobile/app/couple/loans.tsx`
- Create: `apps/web/src/app/couple/loans/page.tsx`

**Interfaces:**
- Produces: `CoupleLoanSchema` `{ id, workspaceId, lenderUserId, borrowerUserId, principalMinor, remainingMinor, dueDate, note, status: 'open'|'settled' }`; `CoupleLoanPaymentSchema` `{ id, loanId, amountMinor, paidAt, transactionId }`; `applyLoanPayment(loan: CoupleLoan, paymentMinor: number): CoupleLoan`; `summarizeLoans(loans: CoupleLoan[]): { openCount: number; outstandingMinor: number }`.

- [ ] **Step 1: Write the failing test**

```ts
const loan = {
  id: 'l1', workspaceId: 'w1', lenderUserId: 'u1', borrowerUserId: 'u2',
  principalMinor: 100_000, remainingMinor: 60_000, dueDate: null, note: null,
  status: 'open' as const,
};

it('applies partial payments without going negative', () => {
  expect(applyLoanPayment(loan, 25_000).remainingMinor).toBe(35_000);
  expect(applyLoanPayment(loan, 60_000).status).toBe('settled');
  expect(applyLoanPayment(loan, 90_000).remainingMinor).toBe(0);
});

it('summarizes only open loans', () => {
  expect(summarizeLoans([
    { ...loan, remainingMinor: 20_000 },
    { ...loan, id: 'l2', remainingMinor: 0, status: 'settled' },
  ]).outstandingMinor).toBe(20_000);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/core test -- coupleLoans`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement the migration, engine, and screens**

Migration: both tables with FKs to `auth.users` and `workspaces`, RLS using the foundation helpers, index `(workspace_id, status)`. Engine as above. Local schemas plus outbox. Screens list loans, create form, detail with payment history; states Loading/Empty/Error.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/core test -- coupleLoans` and `bash scripts/db-test.sh`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204000011_010_couple_loans.sql packages/core apps/mobile apps/web
git commit -m "feat: add couple loans tracker"
```

---

### Task 2: Credit-card statements

**Files:**
- Create: `supabase/migrations/20261204000012_011_credit_card_statements.sql`
- Create: `packages/core/src/planning/creditCardStatement.ts`
- Modify: `packages/core/src/index.ts`
- Create: `packages/core/tests/creditCardStatement.test.ts`
- Modify: local schemas and repositories as in Task 1
- Create: `apps/mobile/app/wallets/statement.tsx`
- Create: `apps/web/src/app/wallets/statement/page.tsx`

**Interfaces:**
- Produces: `StatementTx = { id: string; amountMinor: number; occurredAt: string; type: 'expense' | 'income' | 'transfer'; installmentGroupId: string | null }`; `CreditCardStatement = { walletId: string; cycleKey: string; statementMinor: number; minimumDueMinor: number; closeDate: string; dueDate: string; paidAt: string | null; paymentTransactionId: string | null }`; `cycleBounds(year: number, month: number, closingDay: number): { openDate: string; closeDate: string; dueDate: string }`; `buildStatement(input: { walletId: string; cycleKey: string; closingDay: number; dueDay: number; transactions: StatementTx[] }): CreditCardStatement`; `minimumDueMinor(statementMinor: number): number` = `Math.min(statementMinor, Math.max(Math.round(statementMinor * 0.05), 50_000))`.

- [ ] **Step 1: Write the failing test**

```ts
it('computes the minimum due with the floor and cap', () => {
  expect(minimumDueMinor(2_000_000)).toBe(100_000);
  expect(minimumDueMinor(600_000)).toBe(50_000);
  expect(minimumDueMinor(20_000)).toBe(20_000);
});

it('clamps a day-31 closing to the last day of february', () => {
  expect(cycleBounds(2027, 2, 31).closeDate).toBe('2027-02-28');
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/core test -- creditCardStatement`
Expected: FAIL.

- [ ] **Step 3: Implement engine, migration, and screens**

Statement amount sums expenses and installments for the cycle minus payments. Paying writes a transfer from the selected bank wallet to the card wallet through the existing ledger repository, then stamps `paidAt` and `paymentTransactionId`.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/core test -- creditCardStatement`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204000012_011_credit_card_statements.sql packages/core apps/mobile apps/web
git commit -m "feat: add credit card statements"
```

---

### Task 3: Duplicate dismissal

**Files:**
- Create: `supabase/migrations/20261204000013_012_duplicate_dismissals.sql`
- Create: `packages/core/src/planning/duplicates.ts`
- Create: `packages/core/tests/duplicates.test.ts`
- Modify: `apps/mobile/app/(tabs)/transactions.tsx`
- Modify: `apps/web/src/app/transactions/page.tsx`

**Interfaces:**
- Produces: `Tx = { id: string; amountMinor: number; occurredAt: string; walletId: string; merchantName: string | null }`; `DuplicatePair = { first: Tx; second: Tx; signature: string }`; `duplicateSignature(tx: Tx): string`; `findDuplicateSuggestions(transactions: Tx[], dismissed: Set<string>): DuplicatePair[]`.

- [ ] **Step 1: Write the failing test**

```ts
const tx = {
  id: 't1', amountMinor: 50_000, occurredAt: '2026-12-04T10:00:00Z',
  walletId: 'w1', merchantName: 'KOPI',
};
const sig = duplicateSignature(tx);
const pair = { first: tx, second: { ...tx, id: 't2' }, signature: sig };

it('signature ignores case and whitespace in merchant', () => {
  expect(duplicateSignature({ ...tx, merchantName: '  kopi  ' })).toBe(sig);
});

it('returns a dismissed pair only when the signature changes', () => {
  expect(findDuplicateSuggestions([pair], new Set([sig]))).toHaveLength(0);
  expect(findDuplicateSuggestions(
    [{ ...pair, second: { ...pair.second, amountMinor: 51_000 } }],
    new Set([sig]),
  )).toHaveLength(1);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/core test -- duplicates`
Expected: FAIL.

- [ ] **Step 3: Implement engine, table, and UI**

Suggestions surface in the ledger as a dismissible row; dismissing writes `duplicate_dismissals` locally and to the outbox.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/core test -- duplicates`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204000013_012_duplicate_dismissals.sql packages/core apps/mobile apps/web
git commit -m "feat: add duplicate dismissal"
```

---

### Task 4: Category merge

**Files:**
- Create: `supabase/migrations/20261204000014_013_merge_categories.sql`
- Create: `supabase/tests/merge_categories.sql`
- Create: `packages/core/src/planning/categoryMerge.ts`
- Create: `packages/core/tests/categoryMerge.test.ts`
- Create: `apps/mobile/app/settings/categories.tsx`
- Modify: `apps/mobile/app/settings/index.tsx`
- Create: `apps/web/src/app/settings/categories/page.tsx`

**Interfaces:**
- Produces: `canMergeCategories(sourceId: string, targetId: string): boolean`; SQL function `public.merge_categories(source_id uuid, target_id uuid) returns void`; owner-only policy.

- [ ] **Step 1: Write the failing test**

```ts
it('rejects merging a category into itself', () => {
  expect(canMergeCategories('a', 'a')).toBe(false);
  expect(canMergeCategories('a', 'b')).toBe(true);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/core test -- categoryMerge`
Expected: FAIL.

- [ ] **Step 3: Implement the RPC and screen**

RPC order: `transactions.category_id`, `transaction_splits.category_id`, `budgets.category_id`, `auto_category_rules.category_id`, `recurring_rules.category_id`, `bills_subscriptions.category_id`, then soft-delete the source. Scope `merge_categories` to the caller's owner role with `security definer` and a membership check. `supabase/tests/merge_categories.sql` inserts one reference in every listed table, calls the RPC, and asserts all references point to the target, the source is soft-deleted, and no orphan rows remain.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/core test -- categoryMerge` and `bash scripts/db-test.sh`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204000014_013_merge_categories.sql packages/core apps/mobile apps/web
git commit -m "feat: add owner category merge"
```

---

### Task 5: E-money terminal mapping

**Files:**
- Create: `supabase/migrations/20261204000015_014_emoney_terminals.sql`
- Create: `packages/core/src/parsers/emoneyTerminal.ts`
- Create: `packages/core/tests/emoneyTerminal.test.ts`
- Modify: `apps/mobile/app/wallets/scan-emoney.tsx`

**Interfaces:**
- Produces: `normalizeTerminalId(raw: string): string`; `terminalLabel(id: string, map: Record<string, string>): string`.

- [ ] **Step 1: Write the failing test**

```ts
it('normalizes padded terminal ids', () => {
  expect(normalizeTerminalId(' 00012345 ')).toBe('12345');
  expect(terminalLabel('12345', { '12345': 'Kopi Senja' })).toBe('Kopi Senja');
  expect(terminalLabel('99999', {})).toBe('Terminal 99999');
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/core test -- emoneyTerminal`
Expected: FAIL.

- [ ] **Step 3: Implement table, engine, and picker**

After an NFC history read, each terminal id links to a label and category; saving updates `last_seen_at`. Owner-only write, member read.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/core test -- emoneyTerminal`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204000015_014_emoney_terminals.sql packages/core apps/mobile
git commit -m "feat: map e-money terminals to categories"
```

---

### Task 6: Profile and local avatar

**Files:**
- Create: `supabase/migrations/20261204000016_015_avatar_fields.sql`
- Create: `packages/core/src/profile/avatar.ts`
- Create: `packages/core/tests/avatar.test.ts`
- Create: `apps/mobile/app/profile/index.tsx`
- Create: `apps/web/src/app/profile/page.tsx`
- Modify: `apps/mobile/app/settings/index.tsx`

**Interfaces:**
- Produces: `avatarFrom(seed: string, style: AvatarStyle, bg: string): { emoji: string; color: string }`; `AvatarStyle = 'animal' | 'food' | 'object'`; profile fields `avatarStyle`, `avatarSeed`, `avatarBg`.

- [ ] **Step 1: Write the failing test**

```ts
it('is deterministic per seed', () => {
  expect(avatarFrom('kirafin', 'animal', '#D4FF00')).toEqual(avatarFrom('kirafin', 'animal', '#D4FF00'));
  expect(avatarFrom('a', 'food', '#D4FF00').emoji).not.toBe(avatarFrom('b', 'food', '#D4FF00').emoji);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/core test -- avatar`
Expected: FAIL.

- [ ] **Step 3: Implement fields, engine, and screen**

Screen shows the avatar, a style picker, a seed input, and eight WCAG-tested background colors. Saving pushes the profile through the existing profile sync path.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/core test -- avatar`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204000016_015_avatar_fields.sql packages/core apps/mobile
git commit -m "feat: add local avatar customization"
```

---

### Task 7: Streak screen

**Files:**
- Create: `apps/mobile/app/reports/streak.tsx`
- Modify: `apps/mobile/app/reports/index.tsx`
- Create: `apps/web/src/app/reports/streak/page.tsx`

**Interfaces:**
- Consumes: `gamification_stats` values and the existing streak engine.
- Produces: a dedicated route rendering current streak, longest streak, and logged days for the cycle.

- [ ] **Step 1: Write the failing test**

Assert the screen renders current and longest streaks, and shows the empty state `"No streak yet. Log one transaction to start."` when both are zero.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/mobile test -- streak`
Expected: FAIL.

- [ ] **Step 3: Implement the route and link**

Move the streak card into the new screen and keep a compact link on Reports.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/mobile test -- streak`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/app/reports apps/web/src/app/reports/streak
git commit -m "feat: add dedicated streak screen"
```

---

### Task 8: Help and legal screens

**Files:**
- Create: `apps/mobile/app/legal/[doc].tsx`
- Create: `apps/mobile/src/content/legal/help.md`
- Create: `apps/mobile/src/content/legal/privacy.md`
- Create: `apps/mobile/src/content/legal/terms.md`
- Modify: `apps/mobile/app/settings/index.tsx`
- Create: `apps/web/src/app/(public)/privacy/page.tsx`
- Create: `apps/web/src/app/(public)/terms/page.tsx`

**Interfaces:**
- Produces: route `/legal/help|privacy|terms`; content imported as bundled markdown with title and `lastUpdated`.

- [ ] **Step 1: Write the failing test**

Assert each document has a non-empty title and body, a `lastUpdated` ISO date, and no em dash.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/mobile test -- legal`
Expected: FAIL.

- [ ] **Step 3: Write original copy and implement the reader**

The reader renders headings and paragraphs, supports back navigation, and shows the last-updated date. No SAVVR text.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/mobile test -- legal`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile apps/web/src/app/(public)
git commit -m "feat: add help and legal screens"
```

---

### Task 9: Couple views

**Files:**
- Create: `apps/mobile/app/couple/index.tsx`
- Create: `apps/mobile/app/couple/review.tsx`
- Create: `apps/mobile/app/couple/wallets.tsx`
- Create: `apps/web/src/app/couple/page.tsx`
- Modify: `apps/mobile/app/(tabs)/menu.tsx`
- Create: `apps/mobile/tests/coupleViews.test.tsx`

**Interfaces:**
- Consumes: `GoalEntity`, `WalletEntity`, `TransactionEntity` from `@kirafin/core`.
- Produces: `coupleSummary(input: { goals: Array<{ targetMinor: number; savedMinor: number }>; wallets: Array<{ cachedBalanceMinor: number; includeInTotalBalance: boolean }>; cycleTransactions: Array<{ amountMinor: number; type: string }> }): { goalProgressPct: number; sharedTotalMinor: number; cycleSpendMinor: number }`.

- [ ] **Step 1: Write the failing test**

```ts
it('summarizes couple goals, shared balance, and cycle spend', () => {
  expect(coupleSummary({
    goals: [{ targetMinor: 100_000, savedMinor: 25_000 }],
    wallets: [
      { cachedBalanceMinor: 100_000, includeInTotalBalance: true },
      { cachedBalanceMinor: 50_000, includeInTotalBalance: true },
      { cachedBalanceMinor: 900_000, includeInTotalBalance: false },
    ],
    cycleTransactions: [
      { amountMinor: 30_000, type: 'expense' },
      { amountMinor: 70_000, type: 'income' },
    ],
  })).toEqual({ goalProgressPct: 25, sharedTotalMinor: 150_000, cycleSpendMinor: 30_000 });
});

it('returns zeros for an empty couple space', () => {
  expect(coupleSummary({ goals: [], wallets: [], cycleTransactions: [] }))
    .toEqual({ goalProgressPct: 0, sharedTotalMinor: 0, cycleSpendMinor: 0 });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/mobile test -- coupleViews`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement the summary and screens**

The couple hub shows three entries: goals progress, shared wallets, and monthly review. Each screen reuses the existing goals, wallets, and reports data for the active couple workspace; no new tables. Add the hub to the menu only for workspaces of type `couple`.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/mobile test -- coupleViews` and `pnpm turbo typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/app/couple apps/mobile/app/(tabs)/menu.tsx apps/mobile/tests/coupleViews.test.tsx apps/web/src/app/couple
git commit -m "feat: add couple hub views"
```
