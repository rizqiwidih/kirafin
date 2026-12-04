-- Migration 013: owner-only category merge.
-- Moves every reference to the target, then soft-deletes the source.

CREATE OR REPLACE FUNCTION public.merge_categories(source_id UUID, target_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_workspace UUID;
BEGIN
  IF source_id = target_id THEN
    RAISE EXCEPTION 'cannot merge a category into itself';
  END IF;

  SELECT workspace_id INTO v_workspace
  FROM public.categories
  WHERE id = source_id AND deleted_at IS NULL;

  IF v_workspace IS NULL THEN
    RAISE EXCEPTION 'source category not found';
  END IF;

  IF public.get_workspace_role(v_workspace) <> 'owner' THEN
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

GRANT EXECUTE ON FUNCTION public.merge_categories(UUID, UUID) TO authenticated;
