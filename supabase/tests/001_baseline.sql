-- Baseline schema assertions after every migration has been applied.
-- Fails when a migration is missing or the owner/member role model regresses.

DO $$
DECLARE
  v_roles TEXT;
BEGIN
  IF to_regclass('public.workspaces') IS NULL THEN
    RAISE EXCEPTION 'workspaces table missing';
  END IF;

  v_roles := (SELECT enum_range(NULL::member_role)::text);
  IF v_roles <> '{owner,member}' THEN
    RAISE EXCEPTION 'member_role must be {owner,member}, found %', v_roles;
  END IF;

  IF to_regclass('public.child_wallet_assignments') IS NOT NULL THEN
    RAISE EXCEPTION 'child_wallet_assignments still exists';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'workspace_invites'
      AND column_name = 'assigned_wallet_ids'
  ) THEN
    RAISE EXCEPTION 'workspace_invites.assigned_wallet_ids still exists';
  END IF;

  IF to_regclass('public.uq_workspace_single_owner') IS NULL THEN
    RAISE EXCEPTION 'single-owner unique index missing on workspace_members';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (qual LIKE '%''admin''%' OR with_check LIKE '%''admin''%'
        OR qual LIKE '%''co_admin''%' OR with_check LIKE '%''co_admin''%'
        OR qual LIKE '%''child''%' OR with_check LIKE '%''child''%'
        OR qual LIKE '%''viewer''%' OR with_check LIKE '%''viewer''%')
  ) THEN
    RAISE EXCEPTION 'a policy still references a legacy role';
  END IF;
END $$;
