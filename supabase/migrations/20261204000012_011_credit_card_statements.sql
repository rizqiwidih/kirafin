-- Migration 011: credit card statement cycles and payment state.

CREATE TABLE credit_card_statements (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  cycle_key TEXT NOT NULL,
  statement_minor BIGINT NOT NULL CHECK (statement_minor >= 0),
  minimum_due_minor BIGINT NOT NULL CHECK (minimum_due_minor >= 0),
  close_date DATE NOT NULL,
  due_date DATE NOT NULL,
  paid_at TIMESTAMPTZ,
  payment_transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server',
  UNIQUE (wallet_id, cycle_key)
);

CREATE INDEX idx_card_statements_ws ON credit_card_statements (workspace_id, due_date)
  WHERE deleted_at IS NULL;

ALTER TABLE credit_card_statements ENABLE ROW LEVEL SECURITY;

CREATE POLICY card_statements_member ON credit_card_statements
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);
