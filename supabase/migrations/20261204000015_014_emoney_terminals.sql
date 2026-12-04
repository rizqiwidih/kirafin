-- Migration 014: e-money terminal id to label and category mapping.

CREATE TABLE emoney_terminals (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  terminal_id TEXT NOT NULL,
  label TEXT NOT NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server',
  UNIQUE (workspace_id, terminal_id)
);

CREATE INDEX idx_emoney_terminals_ws ON emoney_terminals (workspace_id, terminal_id)
  WHERE deleted_at IS NULL;

ALTER TABLE emoney_terminals ENABLE ROW LEVEL SECURITY;

CREATE POLICY emoney_terminals_member ON emoney_terminals
  FOR ALL TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL)
  WITH CHECK (public.get_workspace_role(workspace_id) IS NOT NULL);
