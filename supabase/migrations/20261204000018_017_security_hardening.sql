-- Migration 017: security hardening.
--
-- 1. merge_categories is owner-only and no longer executable by anon (functions
--    inherit EXECUTE for PUBLIC from the default privileges).
-- 2. workspaces.created_by is immutable after insert, except for the documented
--    account-deletion ownership transfer, which runs under
--    kirafin.allow_owner_transfer.
-- 3. Deleting a workspace must not trip the last-owner trigger while cascading
--    into workspace_members.
-- 4. A transaction split must reference a transaction in the same workspace.

-- 1. Owner-only category merge.
CREATE OR REPLACE FUNCTION public.merge_categories(source_id UUID, target_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_workspace UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication required';
  END IF;

  IF source_id = target_id THEN
    RAISE EXCEPTION 'cannot merge a category into itself';
  END IF;

  SELECT workspace_id INTO v_workspace
  FROM public.categories
  WHERE id = source_id AND deleted_at IS NULL;

  IF v_workspace IS NULL THEN
    RAISE EXCEPTION 'source category not found';
  END IF;

  IF public.get_workspace_role(v_workspace) IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'owner role required';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.categories
    WHERE id = target_id AND workspace_id = v_workspace AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'target category is not in the workspace';
  END IF;

  UPDATE public.transactions
  SET category_id = target_id, updated_at = now()
  WHERE category_id = source_id;

  UPDATE public.transaction_splits
  SET category_id = target_id, updated_at = now()
  WHERE category_id = source_id;

  -- A budget for the same cycle already exists on the target: the target wins,
  -- so the duplicate source row is removed before the unique index moves.
  DELETE FROM public.budgets source_budget
  USING public.budgets target_budget
  WHERE source_budget.category_id = source_id
    AND target_budget.category_id = target_id
    AND source_budget.workspace_id = target_budget.workspace_id
    AND source_budget.cycle_key = target_budget.cycle_key;

  UPDATE public.budgets
  SET category_id = target_id, updated_at = now()
  WHERE category_id = source_id;

  UPDATE public.auto_category_rules
  SET category_id = target_id, updated_at = now()
  WHERE category_id = source_id;

  UPDATE public.recurring_rules
  SET category_id = target_id, updated_at = now()
  WHERE category_id = source_id;

  UPDATE public.bills_subscriptions
  SET category_id = target_id, updated_at = now()
  WHERE category_id = source_id;

  UPDATE public.categories
  SET deleted_at = now(), updated_at = now(), version = version + 1
  WHERE id = source_id;
END;
$$;

REVOKE ALL ON FUNCTION public.merge_categories(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_categories(UUID, UUID) TO authenticated;

-- 2. workspaces.created_by is immutable, except for the ownership transfer in
--    delete_account, which sets kirafin.allow_owner_transfer for its transaction.
CREATE OR REPLACE FUNCTION public.enforce_workspace_created_by_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by
     AND current_setting('kirafin.allow_owner_transfer', true) IS DISTINCT FROM 'on'
  THEN
    RAISE EXCEPTION 'workspaces.created_by is immutable';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_workspaces_created_by_immutable ON public.workspaces;
CREATE TRIGGER trg_workspaces_created_by_immutable
  BEFORE UPDATE OF created_by ON public.workspaces
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_workspace_created_by_immutable();

-- 3. Skip last-owner enforcement once the workspace row itself is gone, which
--    is how an ON DELETE CASCADE reaches workspace_members. SECURITY DEFINER so
--    the existence check is not filtered by the caller's RLS view.
CREATE OR REPLACE FUNCTION public.enforce_workspace_owner_present()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('kirafin.allow_owner_transfer', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.workspaces WHERE id = OLD.workspace_id
    ) THEN
      RETURN OLD;
    END IF;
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

-- 4. transaction_splits must reference a transaction in its own workspace.
DROP POLICY IF EXISTS tx_splits_write_scoped ON public.transaction_splits;
CREATE POLICY tx_splits_write_scoped ON public.transaction_splits
  FOR ALL TO authenticated
  USING (
    public.get_workspace_role(workspace_id) IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = transaction_id
        AND t.workspace_id = transaction_splits.workspace_id
    )
  )
  WITH CHECK (
    public.get_workspace_role(workspace_id) IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = transaction_id
        AND t.workspace_id = transaction_splits.workspace_id
    )
  );

-- 5. Transactions attribute authorship to the authenticated caller, never to a
--    client-supplied UUID. Service-role writes have no auth.uid() and keep theirs.
CREATE OR REPLACE FUNCTION public.enforce_transaction_created_by()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
  ELSIF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    NEW.created_by := OLD.created_by;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_transactions_created_by_insert ON public.transactions;
CREATE TRIGGER trg_transactions_created_by_insert
  BEFORE INSERT ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_transaction_created_by();

DROP TRIGGER IF EXISTS trg_transactions_created_by_update ON public.transactions;
CREATE TRIGGER trg_transactions_created_by_update
  BEFORE UPDATE OF created_by ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_transaction_created_by();
