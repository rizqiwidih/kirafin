-- Migration 010: couple loans and repayments.
-- Tracking only: a loan never changes a wallet balance or net worth.

CREATE TABLE couple_loans (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  lender_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  borrower_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  principal_minor BIGINT NOT NULL CHECK (principal_minor > 0),
  remaining_minor BIGINT NOT NULL CHECK (remaining_minor >= 0),
  due_date DATE,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE couple_loan_payments (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  loan_id UUID NOT NULL REFERENCES couple_loans(id) ON DELETE CASCADE,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  paid_at TIMESTAMPTZ NOT NULL,
  transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE INDEX idx_couple_loans_ws_status ON couple_loans (workspace_id, status)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_couple_loan_payments_loan ON couple_loan_payments (loan_id)
  WHERE deleted_at IS NULL;

ALTER TABLE couple_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE couple_loan_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY couple_loans_member ON couple_loans
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY couple_loan_payments_member ON couple_loan_payments
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);
