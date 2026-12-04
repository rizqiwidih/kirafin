-- Migration 012: dismissed duplicate suggestions.

CREATE TABLE duplicate_dismissals (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  signature TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'pair',
  transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  dismissed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server',
  UNIQUE (workspace_id, signature)
);

CREATE INDEX idx_duplicate_dismissals_ws ON duplicate_dismissals (workspace_id, signature)
  WHERE deleted_at IS NULL;

ALTER TABLE duplicate_dismissals ENABLE ROW LEVEL SECURITY;

CREATE POLICY duplicate_dismissals_member ON duplicate_dismissals
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);
