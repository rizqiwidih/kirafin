-- Allow workspace creators to read workspaces before membership propagates
-- and automatically grant creator admin membership on workspace creation.

DROP POLICY IF EXISTS workspaces_select_member ON public.workspaces;
CREATE POLICY workspaces_select_member ON public.workspaces
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(id) IS NOT NULL OR created_by = auth.uid());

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
    gen_random_uuid(), NEW.id, NEW.created_by, 'admin', NOW(), NOW(), NULL
  )
  ON CONFLICT (workspace_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_workspaces_add_creator_member ON public.workspaces;
CREATE TRIGGER trg_workspaces_add_creator_member
  AFTER INSERT ON public.workspaces
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_workspace_owner();
