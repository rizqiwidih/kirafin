-- Migration 006: Wallet groups, card appearance, PayLater & NFC e-money wallets, extended asset classes (ADR-12).

ALTER TYPE wallet_type ADD VALUE IF NOT EXISTS 'paylater';
ALTER TYPE wallet_type ADD VALUE IF NOT EXISTS 'e_money';

ALTER TYPE asset_class ADD VALUE IF NOT EXISTS 'silver';
ALTER TYPE asset_class ADD VALUE IF NOT EXISTS 'etf';
ALTER TYPE asset_class ADD VALUE IF NOT EXISTS 'bond';

ALTER TYPE tx_source ADD VALUE IF NOT EXISTS 'nfc_emoney';

CREATE TYPE wallet_text_color_mode AS ENUM ('auto', 'light', 'dark');

CREATE TYPE emoney_issuer AS ENUM (
  'mandiri_emoney',
  'bca_flazz',
  'bni_tapcash',
  'bri_brizzi',
  'jakcard',
  'megacash',
  'kmt_commuter',
  'other'
);

CREATE TABLE wallet_groups (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  icon_key TEXT NOT NULL DEFAULT 'folder',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

ALTER TABLE wallets
  ADD COLUMN IF NOT EXISTS wallet_group_id UUID REFERENCES wallet_groups(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS include_in_total_balance BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS text_color_mode wallet_text_color_mode NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS show_name_on_card BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_logo_on_card BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS emoney_issuer emoney_issuer,
  ADD COLUMN IF NOT EXISTS card_uid_hash TEXT,
  ADD COLUMN IF NOT EXISTS card_last4 CHAR(4),
  ADD COLUMN IF NOT EXISTS last_nfc_synced_at TIMESTAMPTZ;

-- Credit cards and PayLater accounts default to excluded from liquid recorded total balance.
UPDATE wallets
SET include_in_total_balance = FALSE
WHERE type::text IN ('credit_card', 'paylater');

CREATE INDEX IF NOT EXISTS idx_wallet_groups_ws ON wallet_groups (workspace_id, sort_order)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_wallets_group ON wallets (workspace_id, wallet_group_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_wallets_card_uid ON wallets (workspace_id, card_uid_hash)
  WHERE card_uid_hash IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE wallet_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY wallet_groups_select_member ON wallet_groups
  FOR SELECT TO authenticated
  USING (public.get_workspace_role(workspace_id) IS NOT NULL);

CREATE POLICY wallet_groups_insert_managers ON wallet_groups
  FOR INSERT TO authenticated
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

CREATE POLICY wallet_groups_update_managers ON wallet_groups
  FOR UPDATE TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'))
  WITH CHECK (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));

CREATE POLICY wallet_groups_delete_managers ON wallet_groups
  FOR DELETE TO authenticated
  USING (public.get_workspace_role(workspace_id) IN ('admin', 'co_admin'));
