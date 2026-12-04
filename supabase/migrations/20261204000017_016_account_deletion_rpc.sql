-- Migration 016: atomic account deletion.
-- One transaction revokes invites, transfers or retires owned workspaces, and
-- deletes the auth user. Only the service role may call it.

ALTER TABLE public.workspace_ai_configs
  ALTER COLUMN updated_by DROP NOT NULL;
ALTER TABLE public.workspace_ai_configs
  DROP CONSTRAINT IF EXISTS workspace_ai_configs_updated_by_fkey;
ALTER TABLE public.workspace_ai_configs
  ADD CONSTRAINT workspace_ai_configs_updated_by_fkey
  FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.delete_account(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  workspace RECORD;
  successor_id UUID;
  successor_user UUID;
BEGIN
  PERFORM set_config('kirafin.allow_owner_transfer', 'on', true);

  UPDATE public.workspace_invites
  SET revoked_at = now()
  WHERE created_by = p_user_id AND revoked_at IS NULL;

  FOR workspace IN
    SELECT id FROM public.workspaces
    WHERE created_by = p_user_id AND deleted_at IS NULL
  LOOP
    SELECT id, user_id INTO successor_id, successor_user
    FROM public.workspace_members
    WHERE workspace_id = workspace.id
      AND user_id <> p_user_id
      AND deleted_at IS NULL
    ORDER BY joined_at, id
    LIMIT 1;

    IF successor_id IS NULL THEN
      UPDATE public.workspaces
      SET deleted_at = now(), updated_at = now()
      WHERE id = workspace.id;
    ELSE
      UPDATE public.workspace_members
      SET role = 'member', updated_at = now()
      WHERE workspace_id = workspace.id AND user_id = p_user_id;

      UPDATE public.workspace_members
      SET role = 'owner', updated_at = now()
      WHERE id = successor_id;

      UPDATE public.workspaces
      SET created_by = successor_user, updated_at = now()
      WHERE id = workspace.id;
    END IF;

    successor_id := NULL;
    successor_user := NULL;
  END LOOP;

  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_account(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_account(UUID) TO service_role;
