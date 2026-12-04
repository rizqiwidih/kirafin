-- Migration 009: authorship survives auth-user deletion.
--
-- Deleting an auth user must not erase shared ledger history. These columns
-- become nullable and use ON DELETE SET NULL, so a transaction keeps its row
-- with a neutral "(deleted user)" author.
--
-- The owner-present trigger allows the service role to move ownership before
-- the auth delete; every client role stays protected.

ALTER TABLE public.workspaces DROP CONSTRAINT IF EXISTS workspaces_created_by_fkey;
ALTER TABLE public.workspaces ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE public.workspaces
  ADD CONSTRAINT workspaces_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_created_by_fkey;
ALTER TABLE public.transactions ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.workspace_invites DROP CONSTRAINT IF EXISTS workspace_invites_created_by_fkey;
ALTER TABLE public.workspace_invites ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE public.workspace_invites
  ADD CONSTRAINT workspace_invites_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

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
