-- Migration 005: Helper functions and full Row Level Security policies for all 4 workspace roles.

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
  SELECT CASE public.get_workspace_role(ws_id)
    WHEN 'admin' THEN TRUE
    WHEN 'co_admin' THEN TRUE
    WHEN 'viewer' THEN TRUE
    WHEN 'child' THEN EXISTS (
      SELECT 1
      FROM public.child_wallet_assignments
      WHERE workspace_id = ws_id
        AND user_id = auth.uid()
        AND wallet_id = w_id
    )
    ELSE FALSE
  END;
$$;

-- user_profiles
CREATE POLICY user_profiles_select_own ON user_profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid());

CREATE POLICY user_profiles_insert_own ON user_profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

CREATE POLICY user_profiles_update_own ON user_profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- workspaces
CREATE POLICY workspaces_select_member ON workspaces
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(id) IS NOT NULL);

CREATE POLICY workspaces_insert_creator ON workspaces
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());

CREATE POLICY workspaces_update_admin ON workspaces
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(id) IN ('admin', 'co_admin'));

CREATE POLICY workspaces_delete_admin ON workspaces
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(id) = 'admin');

-- workspace_members
CREATE POLICY workspace_members_select_member ON workspace_members
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY workspace_members_insert_admin_or_creator ON workspace_members
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_workspace_role(workspace_id) = 'admin'
    OR (
      user_id = auth.uid()
      AND role = 'admin'
      AND EXISTS (
        SELECT 1 FROM public.workspaces w
        WHERE w.id = workspace_id AND w.created_by = auth.uid()
      )
    )
  );

CREATE POLICY workspace_members_update_admin ON workspace_members
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'admin')
  WITH CHECK (public.get_workspace_role(workspace_id) = 'admin');

CREATE POLICY workspace_members_delete_admin ON workspace_members
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'admin');

-- workspace_invites (admin only)
CREATE POLICY workspace_invites_select_admin ON workspace_invites
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'admin');

CREATE POLICY workspace_invites_insert_admin ON workspace_invites
  FOR INSERT TO authenticated
  WITH CHECK (public.get_workspace_role(workspace_id) = 'admin' AND created_by = auth.uid());

CREATE POLICY workspace_invites_update_admin ON workspace_invites
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'admin')
  WITH CHECK (public.get_workspace_role(workspace_id) = 'admin');

CREATE POLICY workspace_invites_delete_admin ON workspace_invites
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'admin');

-- child_wallet_assignments
CREATE POLICY child_assignments_select ON child_wallet_assignments
  FOR SELECT TO authenticated
  USING (
    public.get_workspace_role(workspace_id) = 'admin'
    OR user_id = auth.uid()
  );

CREATE POLICY child_assignments_write_admin ON child_wallet_assignments
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'admin')
  WITH CHECK (public.get_workspace_role(workspace_id) = 'admin');

-- wallets
CREATE POLICY wallets_select_accessible ON wallets
  FOR SELECT TO authenticated
  USING (public.can_access_wallet(workspace_id, id));

CREATE POLICY wallets_insert_managers ON wallets
  FOR INSERT TO authenticated
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

CREATE POLICY wallets_update_managers ON wallets
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

CREATE POLICY wallets_delete_managers ON wallets
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- categories
CREATE POLICY categories_select_member ON categories
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY categories_write_managers ON categories
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- transactions (child strictly restricted to assigned wallets on both source and counterparty)
CREATE POLICY transactions_select_accessible ON transactions
  FOR SELECT TO authenticated
  USING (public.can_access_wallet(workspace_id, wallet_id));

CREATE POLICY transactions_insert_scoped ON transactions
  FOR INSERT TO authenticated
  WITH CHECK (
    public.get_workspace_role(workspace_id) IN ('admin', 'co_admin')
    OR (
      public.get_workspace_role(workspace_id) = 'child'
      AND public.can_access_wallet(workspace_id, wallet_id)
      AND (
        counterparty_wallet_id IS NULL
        OR public.can_access_wallet(workspace_id, counterparty_wallet_id)
      )
    )
  );

CREATE POLICY transactions_update_scoped ON transactions
  FOR UPDATE TO authenticated
  USING (
    public.get_workspace_role(workspace_id) IN ('admin', 'co_admin')
    OR (
      public.get_workspace_role(workspace_id) = 'child'
      AND public.can_access_wallet(workspace_id, wallet_id)
    )
  )
  WITH CHECK (
    public.get_workspace_role(workspace_id) IN ('admin', 'co_admin')
    OR (
      public.get_workspace_role(workspace_id) = 'child'
      AND public.can_access_wallet(workspace_id, wallet_id)
      AND (
        counterparty_wallet_id IS NULL
        OR public.can_access_wallet(workspace_id, counterparty_wallet_id)
      )
    )
  );

CREATE POLICY transactions_delete_scoped ON transactions
  FOR DELETE TO authenticated
  USING (
    public.get_workspace_role(workspace_id) IN ('admin', 'co_admin')
    OR (
      public.get_workspace_role(workspace_id) = 'child'
      AND public.can_access_wallet(workspace_id, wallet_id)
    )
  );

-- transaction_splits
CREATE POLICY tx_splits_select_accessible ON transaction_splits
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.transactions t
      WHERE t.id = transaction_id AND public.can_access_wallet(t.workspace_id, t.wallet_id)
    )
  );

CREATE POLICY tx_splits_write_scoped ON transaction_splits
  FOR ALL TO authenticated
  USING (
    public.get_workspace_role(workspace_id) IN ('admin', 'co_admin')
    OR (
      public.get_workspace_role(workspace_id) = 'child'
      AND EXISTS (
        SELECT 1 FROM public.transactions t
        WHERE t.id = transaction_id AND public.can_access_wallet(t.workspace_id, t.wallet_id)
      )
    )
  )
  WITH CHECK (
    public.get_workspace_role(workspace_id) IN ('admin', 'co_admin')
    OR (
      public.get_workspace_role(workspace_id) = 'child'
      AND EXISTS (
        SELECT 1 FROM public.transactions t
        WHERE t.id = transaction_id AND public.can_access_wallet(t.workspace_id, t.wallet_id)
      )
    )
  );

-- auto_category_rules
CREATE POLICY auto_rules_select_member ON auto_category_rules
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY auto_rules_write_managers ON auto_category_rules
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- budgets
CREATE POLICY budgets_select_member ON budgets
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY budgets_write_managers ON budgets
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- recurring_rules
CREATE POLICY recurring_select_accessible ON recurring_rules
  FOR SELECT TO authenticated
  USING (public.can_access_wallet(workspace_id, wallet_id));

CREATE POLICY recurring_write_managers ON recurring_rules
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- bills_subscriptions
CREATE POLICY bills_select_member ON bills_subscriptions
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin', 'viewer'));

CREATE POLICY bills_write_managers ON bills_subscriptions
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- goals
CREATE POLICY goals_select_member ON goals
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin', 'viewer'));

CREATE POLICY goals_write_managers ON goals
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- debts_receivables & debt_payments
CREATE POLICY debts_select_member ON debts_receivables
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin', 'viewer'));

CREATE POLICY debts_write_managers ON debts_receivables
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

CREATE POLICY debt_payments_select_member ON debt_payments
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin', 'viewer'));

CREATE POLICY debt_payments_write_managers ON debt_payments
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- investment_holdings
CREATE POLICY investments_select_accessible ON investment_holdings
  FOR SELECT TO authenticated
  USING (public.can_access_wallet(workspace_id, wallet_id));

CREATE POLICY investments_write_managers ON investment_holdings
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- allocation_pockets
CREATE POLICY pockets_select_member ON allocation_pockets
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin', 'viewer'));

CREATE POLICY pockets_write_managers ON allocation_pockets
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- notification_rules
CREATE POLICY notif_rules_select_member ON notification_rules
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin', 'viewer'));

CREATE POLICY notif_rules_write_managers ON notification_rules
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

-- market_rates (read-only cache for signed-in users; refreshed by Edge Functions via service role)
CREATE POLICY market_rates_select_authenticated ON market_rates
  FOR SELECT TO authenticated
  USING (TRUE);

-- gamification_stats
CREATE POLICY gamification_select_own ON gamification_stats
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY gamification_write_own ON gamification_stats
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (user_id = auth.uid() AND public.get_workspace_role(workspace_id) IS NOT NULL);

-- workspace_ai_configs (members can read public metadata via view; only admin writes via Edge Functions)
CREATE POLICY ai_config_select_member ON workspace_ai_configs
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY ai_config_write_admin ON workspace_ai_configs
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) = 'admin')
  WITH CHECK (public.get_workspace_role(workspace_id) = 'admin');
