-- Migration 007: collapse workspace roles to owner/member.
--
-- Rewrites member_role, migrates existing rows deterministically, drops the
-- child wallet assignment model, and recreates every RLS policy for the new
-- two-role model. Policies are dropped before the enum swap so no stale
-- expression can survive the type change.
--
-- Mapping: 'admin' -> 'owner' (earliest joined admin per workspace), every
-- other legacy role -> 'member'. A workspace without any admin promotes its
-- earliest member so no workspace is left ownerless.

-- 1. Drop every policy before touching functions and types.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- 2. Replace the role enum.
CREATE TYPE member_role_new AS ENUM ('owner', 'member');

ALTER TABLE public.workspace_members ADD COLUMN role_new member_role_new;

UPDATE public.workspace_members m
SET role_new = CASE
  WHEN m.role = 'admin'
    AND m.id = (
      SELECT a.id
      FROM public.workspace_members a
      WHERE a.workspace_id = m.workspace_id
        AND a.role = 'admin'
        AND a.deleted_at IS NULL
      ORDER BY a.joined_at, a.id
      LIMIT 1
    )
  THEN 'owner'::member_role_new
  ELSE 'member'::member_role_new
END;

UPDATE public.workspace_members m
SET role_new = 'owner'::member_role_new
WHERE m.id IN (
  SELECT DISTINCT ON (w.id) mm.id
  FROM public.workspaces w
  JOIN public.workspace_members mm
    ON mm.workspace_id = w.id AND mm.deleted_at IS NULL
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.workspace_members o
    WHERE o.workspace_id = w.id
      AND o.role = 'admin'
      AND o.deleted_at IS NULL
  )
  ORDER BY w.id, mm.joined_at, mm.id
);

ALTER TABLE public.workspace_members DROP COLUMN role;
ALTER TABLE public.workspace_members RENAME COLUMN role_new TO role;
ALTER TABLE public.workspace_members ALTER COLUMN role SET NOT NULL;

-- 3. Invites carry no role choice beyond member and no wallet assignment.
ALTER TABLE public.workspace_invites DROP CONSTRAINT IF EXISTS workspace_invites_role_check;
ALTER TABLE public.workspace_invites
  ALTER COLUMN role TYPE member_role_new USING 'member'::member_role_new;
ALTER TABLE public.workspace_invites
  ADD CONSTRAINT workspace_invites_role_check CHECK (role = 'member');
ALTER TABLE public.workspace_invites DROP COLUMN IF EXISTS assigned_wallet_ids;

-- 4. Swap the type.
DROP FUNCTION IF EXISTS public.can_access_wallet(uuid, uuid);
DROP FUNCTION IF EXISTS public.get_workspace_role(uuid);
DROP TYPE IF EXISTS member_role;
ALTER TYPE member_role_new RENAME TO member_role;

-- 5. Child wallet assignments are gone; every member reaches every wallet.
DROP TABLE IF EXISTS public.child_wallet_assignments;

CREATE UNIQUE INDEX IF NOT EXISTS uq_workspace_single_owner
  ON public.workspace_members (workspace_id)
  WHERE role = 'owner' AND deleted_at IS NULL;

-- 6. Recreate helper functions for the new model.
CREATE OR REPLACE FUNCTION public.get_workspace_role(ws_id UUID)
RETURNS member_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT role
  FROM public.workspace_members
  WHERE workspace_id = ws_id
    AND user_id = auth.uid()
    AND deleted_at IS NULL
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.can_access_wallet(ws_id UUID, w_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.get_workspace_role(ws_id) IS NOT NULL;
$$;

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

-- 7. Recreate every policy. Owner-only: workspace settings, invites, member
--    management, AI config. Every member reads and writes financial data.

-- user_profiles
CREATE POLICY user_profiles_select_own ON public.user_profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid());

CREATE POLICY user_profiles_insert_own ON public.user_profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

CREATE POLICY user_profiles_update_own ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- workspaces
CREATE POLICY workspaces_select_member ON public.workspaces
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(id) IS NOT NULL OR created_by = auth.uid());

CREATE POLICY workspaces_insert_creator ON public.workspaces
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());

CREATE POLICY workspaces_update_admin ON public.workspaces
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(id) = 'owner')
  WITH CHECK (public.get_workspace_role(id) = 'owner');

CREATE POLICY workspaces_delete_admin ON public.workspaces
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(id) = 'owner');

-- workspace_members
CREATE POLICY workspace_members_select_member ON public.workspace_members
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY workspace_members_insert_admin_or_creator ON public.workspace_members
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_workspace_role(workspace_id) = 'owner'
    OR (
      user_id = auth.uid()
      AND role = 'owner'
      AND EXISTS (
        SELECT 1 FROM public.workspaces w
        WHERE w.id = workspace_id AND w.created_by = auth.uid()
      )
    )
  );

CREATE POLICY workspace_members_update_admin ON public.workspace_members
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'owner')
  WITH CHECK (public.get_workspace_role(workspace_id) = 'owner');

CREATE POLICY workspace_members_delete_admin ON public.workspace_members
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'owner');

-- workspace_invites
CREATE POLICY workspace_invites_select_admin ON public.workspace_invites
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'owner');

CREATE POLICY workspace_invites_insert_admin ON public.workspace_invites
  FOR INSERT TO authenticated
  WITH CHECK (public.get_workspace_role(workspace_id) = 'owner' AND created_by = auth.uid());

CREATE POLICY workspace_invites_update_admin ON public.workspace_invites
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'owner')
  WITH CHECK (public.get_workspace_role(workspace_id) = 'owner');

CREATE POLICY workspace_invites_delete_admin ON public.workspace_invites
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'owner');

-- wallets
CREATE POLICY wallets_select_accessible ON public.wallets
  FOR SELECT TO authenticated
  USING (public.can_access_wallet(workspace_id, id));

CREATE POLICY wallets_insert_managers ON public.wallets
  FOR INSERT TO authenticated
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY wallets_update_managers ON public.wallets
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY wallets_delete_managers ON public.wallets
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

-- categories
CREATE POLICY categories_select_member ON public.categories
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY categories_write_managers ON public.categories
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- transactions
CREATE POLICY transactions_select_accessible ON public.transactions
  FOR SELECT TO authenticated
  USING (public.can_access_wallet(workspace_id, wallet_id));

CREATE POLICY transactions_insert_scoped ON public.transactions
  FOR INSERT TO authenticated
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY transactions_update_scoped ON public.transactions
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY transactions_delete_scoped ON public.transactions
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

-- transaction_splits
CREATE POLICY tx_splits_select_accessible ON public.transaction_splits
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = transaction_id
        AND public.can_access_wallet(t.workspace_id, t.wallet_id)
    )
  );

CREATE POLICY tx_splits_write_scoped ON public.transaction_splits
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- auto_category_rules
CREATE POLICY auto_rules_select_member ON public.auto_category_rules
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY auto_rules_write_managers ON public.auto_category_rules
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- budgets
CREATE POLICY budgets_select_member ON public.budgets
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY budgets_write_managers ON public.budgets
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- recurring_rules
CREATE POLICY recurring_select_accessible ON public.recurring_rules
  FOR SELECT TO authenticated
  USING (public.can_access_wallet(workspace_id, wallet_id));

CREATE POLICY recurring_write_managers ON public.recurring_rules
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- bills_subscriptions
CREATE POLICY bills_select_member ON public.bills_subscriptions
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY bills_write_managers ON public.bills_subscriptions
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- goals
CREATE POLICY goals_select_member ON public.goals
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY goals_write_managers ON public.goals
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- debts_receivables
CREATE POLICY debts_select_member ON public.debts_receivables
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY debts_write_managers ON public.debts_receivables
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- debt_payments
CREATE POLICY debt_payments_select_member ON public.debt_payments
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY debt_payments_write_managers ON public.debt_payments
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- investment_holdings
CREATE POLICY investments_select_accessible ON public.investment_holdings
  FOR SELECT TO authenticated
  USING (public.can_access_wallet(workspace_id, wallet_id));

CREATE POLICY investments_write_managers ON public.investment_holdings
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- allocation_pockets
CREATE POLICY pockets_select_member ON public.allocation_pockets
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY pockets_write_managers ON public.allocation_pockets
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- notification_rules
CREATE POLICY notif_rules_select_member ON public.notification_rules
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY notif_rules_write_managers ON public.notification_rules
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

-- market_rates
CREATE POLICY market_rates_select_authenticated ON public.market_rates
  FOR SELECT TO authenticated
  USING (TRUE);

-- gamification_stats
CREATE POLICY gamification_select_own ON public.gamification_stats
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY gamification_write_own ON public.gamification_stats
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (user_id = auth.uid() AND public.get_workspace_role(workspace_id) IS NOT NULL);

-- workspace_ai_configs
CREATE POLICY ai_config_select_member ON public.workspace_ai_configs
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY ai_config_write_admin ON public.workspace_ai_configs
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'owner')
  WITH CHECK (public.get_workspace_role(workspace_id) = 'owner');

-- wallet_groups
CREATE POLICY wallet_groups_select_member ON public.wallet_groups
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY wallet_groups_insert_managers ON public.wallet_groups
  FOR INSERT TO authenticated
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY wallet_groups_update_managers ON public.wallet_groups
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY wallet_groups_delete_managers ON public.wallet_groups
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);
