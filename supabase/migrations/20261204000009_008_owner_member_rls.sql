-- Migration 008: owner-only helper and last-owner protection.
--
-- Migration 007 already recreated every policy for the two-role model. This
-- migration adds the one invariant policies cannot express: a workspace can
-- never lose its last active owner through a demotion or a soft delete.
--
-- Account deletion transfers ownership. The delete-account function sets
-- `kirafin.allow_owner_transfer = 'on'` for the duration of the transfer so the
-- owner can be demoted before the successor is promoted.

CREATE OR REPLACE FUNCTION public.is_workspace_owner(ws_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.get_workspace_role(ws_id) = 'owner';
$$;

CREATE OR REPLACE FUNCTION public.enforce_workspace_owner_present()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('kirafin.allow_owner_transfer', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.role <> 'owner' OR OLD.deleted_at IS NOT NULL THEN
      RETURN OLD;
    END IF;
    IF NOT EXISTS (
      SELECT 1
      FROM public.workspace_members
      WHERE workspace_id = OLD.workspace_id
        AND id <> OLD.id
        AND role = 'owner'
        AND deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'workspace % must keep at least one owner', OLD.workspace_id;
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.role = 'owner'
     AND OLD.deleted_at IS NULL
     AND (NEW.role <> 'owner' OR NEW.deleted_at IS NOT NULL)
     AND NOT EXISTS (
       SELECT 1
       FROM public.workspace_members
       WHERE workspace_id = OLD.workspace_id
         AND id <> OLD.id
         AND role = 'owner'
         AND deleted_at IS NULL
     )
  THEN
    RAISE EXCEPTION 'workspace % must keep at least one owner', OLD.workspace_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_workspace_members_keep_owner ON public.workspace_members;
CREATE TRIGGER trg_workspace_members_keep_owner
  BEFORE UPDATE OR DELETE ON public.workspace_members
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_workspace_owner_present();

-- The creator bootstrap inserts an owner row; allow it to keep its role even
-- when the insert happens before the trigger above exists in older databases.
CREATE OR REPLACE FUNCTION public.handle_new_workspace_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.workspace_members (
    id, workspace_id, user_id, role, joined_at, updated_at, deleted_at
  ) VALUES (
    gen_random_uuid(), NEW.id, NEW.created_by, 'owner', NOW(), NOW(), NULL
  )
  ON CONFLICT (workspace_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
