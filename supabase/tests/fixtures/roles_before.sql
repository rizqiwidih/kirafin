-- Legacy role fixture, applied after 20261204000007 and before
-- 20261204000008_007_owner_member_roles.sql.
--
-- Workspace ...201 holds two admin rows with distinct joined_at, plus child and
-- viewer members. Workspace ...202 has no admin at all.

BEGIN;

ALTER TABLE public.workspaces DISABLE TRIGGER trg_workspaces_add_creator_member;

INSERT INTO auth.users (id, email) VALUES
  ('0195a000-0000-7000-8000-000000000101', 'admin@kirafin.test'),
  ('0195a000-0000-7000-8000-000000000102', 'coadmin@kirafin.test'),
  ('0195a000-0000-7000-8000-000000000103', 'child@kirafin.test'),
  ('0195a000-0000-7000-8000-000000000104', 'viewer@kirafin.test')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.workspaces (id, name, type, created_by) VALUES
  ('0195a000-0000-7000-8000-000000000201', 'Family Test', 'family',
   '0195a000-0000-7000-8000-000000000102'),
  ('0195a000-0000-7000-8000-000000000202', 'Ownerless Test', 'family',
   '0195a000-0000-7000-8000-000000000103');

INSERT INTO public.workspace_members (id, workspace_id, user_id, role, joined_at) VALUES
  ('0195a000-0000-7000-8000-000000000401', '0195a000-0000-7000-8000-000000000201',
   '0195a000-0000-7000-8000-000000000102', 'admin', '2026-01-01T00:00:00Z'),
  ('0195a000-0000-7000-8000-000000000402', '0195a000-0000-7000-8000-000000000201',
   '0195a000-0000-7000-8000-000000000101', 'admin', '2026-01-02T00:00:00Z'),
  ('0195a000-0000-7000-8000-000000000403', '0195a000-0000-7000-8000-000000000201',
   '0195a000-0000-7000-8000-000000000103', 'child', '2026-01-03T00:00:00Z'),
  ('0195a000-0000-7000-8000-000000000404', '0195a000-0000-7000-8000-000000000201',
   '0195a000-0000-7000-8000-000000000104', 'viewer', '2026-01-04T00:00:00Z'),
  ('0195a000-0000-7000-8000-000000000405', '0195a000-0000-7000-8000-000000000202',
   '0195a000-0000-7000-8000-000000000103', 'child', '2026-02-01T00:00:00Z'),
  ('0195a000-0000-7000-8000-000000000406', '0195a000-0000-7000-8000-000000000202',
   '0195a000-0000-7000-8000-000000000104', 'viewer', '2026-02-02T00:00:00Z');

INSERT INTO public.wallets (id, workspace_id, name, type, opening_balance_minor, cached_balance_minor) VALUES
  ('0195a000-0000-7000-8000-000000000301', '0195a000-0000-7000-8000-000000000201',
   'Child Allowance', 'e_wallet', 200000, 200000);

INSERT INTO public.child_wallet_assignments (workspace_id, user_id, wallet_id, assigned_by) VALUES
  ('0195a000-0000-7000-8000-000000000201', '0195a000-0000-7000-8000-000000000103',
   '0195a000-0000-7000-8000-000000000301', '0195a000-0000-7000-8000-000000000101');

INSERT INTO public.workspace_invites (id, workspace_id, invite_code, role, created_by, expires_at) VALUES
  ('0195a000-0000-7000-8000-000000000601', '0195a000-0000-7000-8000-000000000201',
   'KRF-LEGACY1', 'viewer', '0195a000-0000-7000-8000-000000000101', '2026-12-31T00:00:00Z');

ALTER TABLE public.workspaces ENABLE TRIGGER trg_workspaces_add_creator_member;

COMMIT;
