-- Asserts migration 007 collapsed the legacy roles seeded by
-- supabase/tests/fixtures/roles_before.sql.

DO $$
DECLARE
  v_roles TEXT;
  v_owner_201 UUID;
  v_owner_202 UUID;
  v_owner_count INTEGER;
BEGIN
  v_roles := (SELECT enum_range(NULL::member_role)::text);
  IF v_roles <> '{owner,member}' THEN
    RAISE EXCEPTION 'member_role enum not rewritten: %', v_roles;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'child_wallet_assignments'
  ) THEN
    RAISE EXCEPTION 'child_wallet_assignments still exists';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'workspace_invites' AND column_name = 'assigned_wallet_ids'
  ) THEN
    RAISE EXCEPTION 'assigned_wallet_ids still exists';
  END IF;

  -- Workspace ...201: the earliest joined admin becomes owner, the later admin
  -- becomes member. Identifiers are ordered by joined_at, then id.
  SELECT count(*) INTO v_owner_count
  FROM public.workspace_members
  WHERE workspace_id = '0195a000-0000-7000-8000-000000000201'
    AND role = 'owner';
  IF v_owner_count <> 1 THEN
    RAISE EXCEPTION 'expected exactly one owner in workspace ...201, saw %', v_owner_count;
  END IF;

  SELECT user_id INTO v_owner_201
  FROM public.workspace_members
  WHERE workspace_id = '0195a000-0000-7000-8000-000000000201'
    AND role = 'owner';
  IF v_owner_201 <> '0195a000-0000-7000-8000-000000000102' THEN
    RAISE EXCEPTION 'earliest admin must own workspace ...201, got %', v_owner_201;
  END IF;

  IF (SELECT role FROM public.workspace_members
      WHERE id = '0195a000-0000-7000-8000-000000000402') <> 'member' THEN
    RAISE EXCEPTION 'second admin must become member';
  END IF;

  -- Workspace ...202 had no admin; its earliest member is promoted.
  SELECT count(*) INTO v_owner_count
  FROM public.workspace_members
  WHERE workspace_id = '0195a000-0000-7000-8000-000000000202'
    AND role = 'owner';
  IF v_owner_count <> 1 THEN
    RAISE EXCEPTION 'ownerless workspace ...202 must gain one owner, saw %', v_owner_count;
  END IF;

  SELECT user_id INTO v_owner_202
  FROM public.workspace_members
  WHERE workspace_id = '0195a000-0000-7000-8000-000000000202'
    AND role = 'owner';
  IF v_owner_202 <> '0195a000-0000-7000-8000-000000000103' THEN
    RAISE EXCEPTION 'earliest member must own workspace ...202, got %', v_owner_202;
  END IF;

  -- Invites keep their rows and lose the role choice.
  IF (SELECT role FROM public.workspace_invites
      WHERE id = '0195a000-0000-7000-8000-000000000601') <> 'member' THEN
    RAISE EXCEPTION 'existing invite must become member';
  END IF;

  -- Exactly one owner survives per workspace.
  IF EXISTS (
    SELECT workspace_id
    FROM public.workspace_members
    WHERE role = 'owner' AND deleted_at IS NULL
    GROUP BY workspace_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'workspace with more than one owner';
  END IF;
END $$;
