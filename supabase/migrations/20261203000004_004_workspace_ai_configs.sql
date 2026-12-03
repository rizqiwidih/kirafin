-- Migration 004: Encrypted workspace AI config table and safe public view.

CREATE TABLE workspace_ai_configs (
  workspace_id UUID PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  base_url TEXT NOT NULL,
  encrypted_api_key TEXT NOT NULL,
  encryption_iv TEXT NOT NULL,
  encryption_tag TEXT NOT NULL,
  api_key_last4 TEXT NOT NULL,
  model_id TEXT NOT NULL,
  privacy_mode BOOLEAN NOT NULL DEFAULT TRUE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID NOT NULL REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE workspace_ai_configs ENABLE ROW LEVEL SECURITY;

-- Revoke direct access to ciphertext columns so no client JWT (including admin) can read encrypted secrets.
REVOKE ALL ON public.workspace_ai_configs FROM PUBLIC, anon, authenticated;
GRANT SELECT (workspace_id, base_url, api_key_last4, model_id, privacy_mode, is_enabled, updated_at)
  ON public.workspace_ai_configs TO authenticated;

CREATE OR REPLACE VIEW public.workspace_ai_config_public
WITH (security_invoker = true) AS
SELECT
  workspace_id,
  base_url,
  api_key_last4,
  model_id,
  privacy_mode,
  is_enabled,
  updated_at
FROM public.workspace_ai_configs;

GRANT SELECT ON public.workspace_ai_config_public TO authenticated;
