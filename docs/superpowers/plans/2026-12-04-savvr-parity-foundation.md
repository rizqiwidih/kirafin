# SAVVR Parity Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce Kirafin workspaces to owner/member, make migrations and RLS testable without Docker, and ship account deletion with surviving shared history.

**Architecture:** A PostgreSQL harness applies every migration from scratch or to a staged fixture, then runs SQL assertions. Migration 007 rewrites the role enum and policies; migration 008 detaches authorship so auth deletion succeeds. Clients mirror the new role model and expose deletion from Settings.

**Tech Stack:** Supabase PostgreSQL 15+, Deno Edge Functions, TypeScript, Drizzle SQLite, Dexie, Vitest, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-04-savvr-parity-design.md`

## Global Constraints

- Node `>=22.0.0`, `pnpm@10.34.9`, Turborepo, Biome, Vitest.
- Run installs, turbo, and builds in an executable ext4 workdir (`$HOME/.kirafin-work`), never from `/storage/emulated/0` (KI-13). Sync source changes back to `/storage/emulated/0/Projects/Kirafin`.
- Never build an APK locally; `android-apk.yml` is the only APK path.
- Money is integer minor units (`amount_minor`); floats are forbidden for monetary totals.
- Roles are exactly `owner` and `member`. No `admin`, `co_admin`, `child`, or `viewer` string may remain in code, SQL, tests, or docs.
- Exactly one owner per workspace. Owner-only: invites, member removal, workspace settings, AI config, deletion, category merge.
- Zero em dashes, zero AI buzzwords, zero decorative emojis in UI copy or comments.
- Every data screen keeps Loading, Empty, and Error states. Balance stays masked by default.
- No SAVVR source, assets, copy, or API implementation is copied.

## Review Focus

- A workspace owner deleting their account while another member exists: ownership must transfer to the earliest member and the ledger must survive.
- A workspace with several former `admin` rows: exactly one becomes owner, deterministically, and no migration fails on the enum swap.
- The last owner attempting to leave or demote themselves: rejected by policy, never an ownerless workspace.
- An invite redeemed by someone already in the workspace: rejected without consuming a use.
- Deleted-user authorship: a null `created_by` renders as a neutral label, and no query joins on a missing auth user.

---

### Task 1: PostgreSQL harness and CI gate

**Files:**
- Create: `scripts/db-test.sh`
- Create: `supabase/tests/001_baseline.sql`
- Modify: `.github/workflows/supabase-check.yml`

**Interfaces:**
- Consumes: `supabase/migrations/*.sql` naming order.
- Produces: `scripts/db-test.sh` exit 0 on all migrations plus SQL tests; a CI job that runs the same script against a Postgres service.

- [ ] **Step 1: Write the failing test**

`supabase/tests/001_baseline.sql` asserts the baseline schema:

```sql
DO $$
BEGIN
  IF to_regclass('public.workspaces') IS NULL THEN
    RAISE EXCEPTION 'workspaces table missing';
  END IF;
  IF (SELECT count(*) FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'child_wallet_assignments') <> 1 THEN
    RAISE EXCEPTION 'baseline child_wallet_assignments missing';
  END IF;
END $$;
```

- [ ] **Step 2: Run it to verify it fails**

Run: `bash scripts/db-test.sh`
Expected: FAIL with `No such file or directory` because the script does not exist.

- [ ] **Step 3: Implement `scripts/db-test.sh`**

Behavior: if `PGHOST` is set, use that server; otherwise create a temp cluster with `initdb` on port `55432`, apply `supabase/migrations/*.sql` in filename order via `psql -v ON_ERROR_STOP=1`, then run every `supabase/tests/*.sql` except files whose basename starts with `staged_`, and always stop the cluster on exit. When `DB_PRE_007_FIXTURE` is set, run the migrations before `20261204000008_007_owner_member_roles.sql`, then the fixture, then the rest, then `staged_*.sql` plus the ordinary tests. The script must print each applied migration and each test result.

- [ ] **Step 4: Run it to verify it passes**

Run: `bash scripts/db-test.sh`
Expected: `PASS 001_baseline.sql` and exit 0.

- [ ] **Step 5: Add the CI job**

Add a `services: postgres:16` job step to `supabase-check.yml` that exports `PGHOST=localhost PGPORT=5432 PGUSER=postgres PGPASSWORD=postgres PGDATABASE=postgres` and runs `bash scripts/db-test.sh`.

- [ ] **Step 6: Commit**

```bash
git add scripts/db-test.sh supabase/tests/001_baseline.sql .github/workflows/supabase-check.yml
git commit -m "test: add postgres migration and rls harness"
```

---

### Task 2: Owner/member role migration

**Files:**
- Create: `supabase/migrations/20261204000008_007_owner_member_roles.sql`
- Create: `supabase/tests/staged_007_role_migration.sql`
- Modify: `supabase/tests/001_baseline.sql`

**Interfaces:**
- Consumes: `member_role` enum, `workspace_members`, `workspace_invites`, `child_wallet_assignments`.
- Produces: enum `member_role ('owner','member')`; `workspace_invites.role` limited to `member`; no `assigned_wallet_ids`; no `child_wallet_assignments`.

- [ ] **Step 1: Write the failing test**

`supabase/tests/staged_007_role_migration.sql` seeds `auth.users`, one workspace, and four members with `admin`, `co_admin`, `child`, `viewer` roles plus one child assignment, then asserts after migration:

```sql
DO $$
DECLARE r record;
BEGIN
  IF (SELECT enum_range(NULL::member_role)::text) <> '{owner,member}' THEN
    RAISE EXCEPTION 'member_role enum not rewritten';
  END IF;
  IF (SELECT count(*) FROM workspace_members WHERE role = 'owner') <> 1 THEN
    RAISE EXCEPTION 'expected exactly one owner';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables
             WHERE table_schema='public' AND table_name='child_wallet_assignments') THEN
    RAISE EXCEPTION 'child_wallet_assignments still exists';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name='workspace_invites' AND column_name='assigned_wallet_ids') THEN
    RAISE EXCEPTION 'assigned_wallet_ids still exists';
  END IF;
END $$;
```

The harness needs a staged hook: when `DB_PRE_007_FIXTURE` names a SQL file, `scripts/db-test.sh` applies every migration whose filename sorts before `20261204000008_007_owner_member_roles.sql`, then that fixture, then the remaining migrations, then `supabase/tests/*.sql`. Add that hook in this task.

- [ ] **Step 2: Run it to verify it fails**

Run: `DB_PRE_007_FIXTURE=supabase/tests/fixtures/roles_before.sql bash scripts/db-test.sh`
Expected: FAIL because the enum still contains four roles.

- [ ] **Step 3: Implement migration 007**

Create `member_role_new` as `('owner','member')`; add a temporary role column; map `admin` to `owner` keeping only the earliest-joined admin per workspace as owner and every other row to `member`; drop the old column and type; rename; add the owner-uniqueness partial unique index `(workspace_id) WHERE role = 'owner' AND deleted_at IS NULL`; drop `child_wallet_assignments`; update `workspace_invites` role check and drop `assigned_wallet_ids`.

- [ ] **Step 4: Run it to verify it passes**

Run: `DB_PRE_007_FIXTURE=supabase/tests/fixtures/roles_before.sql bash scripts/db-test.sh`
Expected: `PASS staged_007_role_migration.sql`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204000008_007_owner_member_roles.sql supabase/tests/staged_007_role_migration.sql supabase/tests/001_baseline.sql supabase/tests/fixtures/roles_before.sql scripts/db-test.sh
git commit -m "feat: reduce workspace roles to owner and member"
```

---

### Task 3: RLS for owner/member

**Files:**
- Create: `supabase/migrations/20261204000009_008_owner_member_rls.sql`
- Modify: `supabase/tests/rls.sql`

**Interfaces:**
- Consumes: `member_role`, `workspace_members`, `get_workspace_role`.
- Produces: `get_workspace_role(ws_id)` returning `owner|member|null`; policies: members read/write ledger tables; owner-only membership, invites, workspace settings, AI config, deletion.

- [ ] **Step 1: Write the failing tests**

Rewrite `supabase/tests/rls.sql` identities to `owner`, `member`, `outsider` and assert:

```sql
-- member can insert a transaction in the workspace
-- member cannot insert into workspace_members or workspace_invites
-- owner can insert into workspace_members
-- the last owner cannot update their own role to member
-- outsider sees zero rows from wallets and transactions
-- no role can select encrypted_api_key
```

Each assertion uses `SET ROLE authenticated` plus `request.jwt.claims` for the test user id, as the existing file does.

- [ ] **Step 2: Run it to verify it fails**

Run: `bash scripts/db-test.sh`
Expected: FAIL on member-write and owner-only membership assertions.

- [ ] **Step 3: Implement the policies**

Replace `can_access_wallet` with a membership check; `get_workspace_role` returns the single role. Drop and recreate every policy that names `admin`, `co_admin`, `child`, or `viewer`. Owner-only helper: `public.is_workspace_owner(ws_id)`.

- [ ] **Step 4: Run it to verify it passes**

Run: `bash scripts/db-test.sh`
Expected: `PASS rls.sql`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204000009_008_owner_member_rls.sql supabase/tests/rls.sql
git commit -m "feat: rewrite rls for owner and member roles"
```

---

### Task 4: Core role types and schemas

**Files:**
- Modify: `packages/core/src/types/domain.ts:6`
- Modify: `packages/core/src/schemas/entities.ts`
- Modify: `packages/core/tests/domain.test.ts`

**Interfaces:**
- Produces: `MemberRoleSchema = z.enum(['owner','member'])`, `type MemberRole`; removed `ChildWalletAssignmentSchema` and its exported type.

- [ ] **Step 1: Write the failing test**

In `packages/core/tests/domain.test.ts`:

```ts
import { MemberRoleSchema } from '../src/types/domain';
import * as entities from '../src/schemas/entities';

it('accepts owner and member only', () => {
  expect(MemberRoleSchema.parse('owner')).toBe('owner');
  expect(MemberRoleSchema.parse('member')).toBe('member');
  expect(MemberRoleSchema.safeParse('admin').success).toBe(false);
});

it('no longer exports child wallet assignments', () => {
  expect('ChildWalletAssignmentSchema' in entities).toBe(false);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/core test -- domain.test.ts`
Expected: FAIL because `admin` is still accepted.

- [ ] **Step 3: Implement the schema change**

Change the enum and delete the child-assignment schema, type, and exports.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/core test -- domain.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/types/domain.ts packages/core/src/schemas/entities.ts packages/core/tests/domain.test.ts
git commit -m "feat: drop child and viewer roles from core schemas"
```

---

### Task 5: Local persistence and sync for two roles

**Files:**
- Modify: `apps/mobile/src/db/migrations.ts` (add `MIGRATION_006_SQL`, register version 6)
- Modify: `apps/mobile/src/db/schema.ts`
- Modify: `apps/mobile/src/db/repository.ts`
- Modify: `apps/web/src/db/schema.ts` (version 6)
- Modify: `apps/web/src/db/repository.ts`
- Modify: `apps/web/tests/db.test.ts`

**Interfaces:**
- Produces: local schema version 6 dropping `child_wallet_assignments`, rewriting stored roles, and keeping repositories compiling with `MemberRole = 'owner' | 'member'`.

- [ ] **Step 1: Write the failing test**

In `apps/web/tests/db.test.ts`:

```ts
it('migrates stored roles to owner and member', async () => {
  const db = new KirafinDb('role-migration');
  await db.open();
  await db.table('workspace_members').bulkPut([
    { id: '1', workspaceId: 'w', userId: 'u1', role: 'admin' },
    { id: '2', workspaceId: 'w', userId: 'u2', role: 'child' },
  ]);
  await db.close();
  const upgraded = new KirafinDb('role-migration');
  await upgraded.open();
  const roles = (await upgraded.table('workspace_members').toArray()).map((m) => m.role).sort();
  expect(roles).toEqual(['member', 'owner']);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/web test -- db.test.ts`
Expected: FAIL because version 6 has no upgrade.

- [ ] **Step 3: Implement the version 6 upgrade**

Dexie: `this.version(6).upgrade(tx => tx.table('workspace_members').toCollection().modify(m => { m.role = m.role === 'admin' ? 'owner' : 'member'; }))` and delete the child-assignment table. Mobile: append `MIGRATION_006_SQL` that recreates `workspace_members` with the mapped role and drops `child_wallet_assignments`; register the version. Update repository role guards.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/web test -- db.test.ts` and `pnpm --filter @kirafin/mobile test -- db`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/src/db apps/web/src/db apps/web/tests/db.test.ts
git commit -m "feat: migrate local databases to owner and member"
```

---

### Task 6: Workspace UI for two roles

**Files:**
- Modify: `apps/mobile/app/workspace/members.tsx`
- Create: `apps/mobile/src/workspace/permissions.ts`
- Create: `apps/mobile/tests/permissions.test.ts`
- Modify: `apps/mobile/app/workspace/invite.tsx`
- Modify: `apps/mobile/app/(tabs)/wallets.tsx`
- Modify: `apps/mobile/app/wallets/scan-emoney.tsx`
- Modify: `apps/web/src/app/workspaces/page.tsx`
- Modify: `apps/web/src/app/join/[code]/page.tsx`
- Modify: `supabase/functions/invite-redeem/index.ts`
- Create: `supabase/functions/invite-redeem/index_test.ts`

**Interfaces:**
- Consumes: `MemberRole` from `@kirafin/core`, owner-only writes.
- Produces: screens with no child/viewer branches; member sees read-only membership; owner sees invite, remove, and role transfer; invite redemption inserts role `member` and rejects an existing member without consuming a use.

- [ ] **Step 1: Write the failing test**

Create `apps/mobile/src/workspace/permissions.ts` with `canManageWorkspace`, and test it directly in `apps/mobile/tests/permissions.test.ts`: `member` returns false, `owner` returns true, and a legacy string `admin` is rejected by the type-level fixture (cast through `unknown`). Do not add a screen-render test in this task.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/mobile test -- permissions`
Expected: FAIL because the guard still accepts four roles.

- [ ] **Step 3: Implement the guard and screens**

`canManageWorkspace(role: MemberRole): boolean` returns `role === 'owner'`. Remove child assignment checklists, viewer read-only copy, and role pickers other than member. Invite creation always writes `role: 'member'`. In `invite-redeem`, drop `assigned_wallet_ids` and child assignment inserts, and return `409 ALREADY_MEMBER` before incrementing `used_count` when the caller is already in the workspace.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/mobile test -- permissions` and `pnpm turbo typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile apps/web
git commit -m "feat: gate workspace management to the owner"
```

---

### Task 7: Account deletion backend

**Files:**
- Create: `supabase/migrations/20261204000010_009_created_by_nullable.sql`
- Create: `supabase/functions/delete-account/index.ts`
- Modify: `.github/workflows/supabase-check.yml` (deno check path)
- Create: `supabase/functions/delete-account/index_test.ts`

**Interfaces:**
- Consumes: `createServiceClient`, `getAuthenticatedUserId`, `jsonOk`, `jsonError`.
- Produces: `POST /functions/v1/delete-account` returning `{ deleted: true }`; `workspaces.created_by`, `transactions.created_by`, `workspace_invites.created_by` nullable with `ON DELETE SET NULL`.

- [ ] **Step 1: Write the failing test**

`index_test.ts` (Deno) asserts: rejects unauthenticated; for an owner with a second member, transfers ownership to the earliest member; for an owner alone, removes the workspace; never deletes another user; after deletion, a transaction in a surviving workspace still exists with `created_by IS NULL`.

- [ ] **Step 2: Run it to verify it fails**

Run: `deno test supabase/functions/delete-account/index_test.ts`
Expected: FAIL because the function does not exist.

- [ ] **Step 3: Implement migration and function**

Migration: drop and re-add the three `created_by` foreign keys with `ON DELETE SET NULL` and make the columns nullable. Function order: revoke and soft-delete the caller's invites, transfer owned shared workspaces to the earliest member, null authorship, then `adminClient.auth.admin.deleteUser(userId)`.

- [ ] **Step 4: Run it to verify it passes**

Run: `deno test supabase/functions/delete-account/index_test.ts` and `bash scripts/db-test.sh`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261204000010_009_created_by_nullable.sql supabase/functions/delete-account .github/workflows/supabase-check.yml
git commit -m "feat: add account deletion with surviving ledger history"
```

---

### Task 8: Mobile deletion flow and settings entry

**Files:**
- Create: `apps/mobile/app/settings/delete-account.tsx`
- Modify: `apps/mobile/app/settings/index.tsx`
- Create: `apps/mobile/src/services/deleteAccount.ts`
- Create: `apps/mobile/tests/deleteAccount.test.ts`

**Interfaces:**
- Consumes: `POST /functions/v1/delete-account`, local wipe helpers from sign-out.
- Produces: `deleteAccount(): Promise<void>`; screen with confirmation, re-authentication prompt, and error state.

- [ ] **Step 1: Write the failing test**

Assert `deleteAccount` calls the function once, then wipes SQLite, secure store, and the widget snapshot; a 401 surfaces `"Session expired. Sign in again."`; a 500 keeps local data intact.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/mobile test -- deleteAccount`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement the service and screen**

Service wraps `supabase.functions.invoke('delete-account')` and only wipes after `{ deleted: true }`. Screen lists what is deleted, requires typing the workspace name or re-entering the password, and renders Loading, Error with retry, and Success.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/mobile test -- deleteAccount`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/app/settings/delete-account.tsx apps/mobile/app/settings/index.tsx apps/mobile/src/services/deleteAccount.ts apps/mobile/tests/deleteAccount.test.ts
git commit -m "feat: add account deletion flow on mobile"
```

---

### Task 9: Documentation and ADR update

**Files:**
- Modify: `docs/PROGRESS.md` (ADR-05 superseded, session log)
- Modify: `docs/PRD.md` (role matrix, non-goals)
- Modify: `docs/DATABASE.md` (schema and RLS)
- Modify: `docs/TEST-PLAN.md` (owner/member matrix)
- Modify: `docs/UI-SPEC.md` and `docs/USER-FLOW.md` (no child/viewer)

**Interfaces:**
- Produces: documentation that matches the shipped two-role model, with the superseding ADR dated 2026-12-04.

- [ ] **Step 1: Write the failing check**

Run: `grep -rnE "co_admin|'child'|'viewer'|assigned_wallet" docs/ --include='*.md' | grep -v superpowers`
Expected before the edit: many matches.

- [ ] **Step 2: Update the documents**

Rewrite the role matrix to owner/member, mark ADR-05 superseded, and delete child-wallet sections. Keep the design and plan documents untouched.

- [ ] **Step 3: Run the check**

Run: `grep -rnE "co_admin|'child'|'viewer'|assigned_wallet" docs/ --include='*.md' | grep -v superpowers`
Expected: no output.

- [ ] **Step 4: Commit**

```bash
git add docs
git commit -m "docs: record owner and member role model"
```
