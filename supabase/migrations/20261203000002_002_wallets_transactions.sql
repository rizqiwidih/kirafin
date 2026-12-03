-- Migration 002: Wallets, child wallet isolation, categories, transactions, splits, and rules.

CREATE TYPE wallet_type AS ENUM ('cash', 'bank', 'e_wallet', 'credit_card', 'investment');
CREATE TYPE tx_type AS ENUM ('expense', 'income', 'transfer', 'adjustment');
CREATE TYPE budget_bucket AS ENUM ('needs', 'wants', 'savings', 'none');
CREATE TYPE tx_source AS ENUM (
  'manual',
  'notification_auto',
  'notification_draft',
  'voice_local',
  'voice_ai',
  'receipt_ocr',
  'receipt_ai',
  'import_csv',
  'import_xlsx',
  'import_pdf',
  'share_intent',
  'recurring',
  'reconcile'
);

CREATE TABLE wallets (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type wallet_type NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'IDR',
  opening_balance_minor BIGINT NOT NULL DEFAULT 0,
  cached_balance_minor BIGINT NOT NULL DEFAULT 0,
  credit_limit_minor BIGINT CHECK (credit_limit_minor IS NULL OR credit_limit_minor > 0),
  statement_day SMALLINT CHECK (statement_day BETWEEN 1 AND 31),
  due_day SMALLINT CHECK (due_day BETWEEN 1 AND 31),
  institution_code TEXT,
  color_token TEXT NOT NULL DEFAULT 'emerald',
  icon_key TEXT NOT NULL DEFAULT 'wallet',
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE child_wallet_assignments (
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  assigned_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id, wallet_id)
);

CREATE TABLE categories (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tx_kind TEXT NOT NULL CHECK (tx_kind IN ('expense', 'income')),
  budget_bucket budget_bucket NOT NULL DEFAULT 'wants',
  icon_key TEXT NOT NULL,
  color_token TEXT NOT NULL DEFAULT 'slate',
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE transactions (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  counterparty_wallet_id UUID REFERENCES wallets(id) ON DELETE RESTRICT,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  type tx_type NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency_code CHAR(3) NOT NULL DEFAULT 'IDR',
  fx_rate_to_base NUMERIC(18, 8) NOT NULL DEFAULT 1 CHECK (fx_rate_to_base > 0),
  base_amount_minor BIGINT NOT NULL CHECK (base_amount_minor > 0),
  fee_minor BIGINT NOT NULL DEFAULT 0 CHECK (fee_minor >= 0),
  adjustment_direction TEXT CHECK (adjustment_direction IN ('in', 'out')),
  split_bill_advance_minor BIGINT NOT NULL DEFAULT 0 CHECK (split_bill_advance_minor >= 0),
  occurred_at TIMESTAMPTZ NOT NULL,
  merchant_name TEXT,
  note TEXT,
  source tx_source NOT NULL DEFAULT 'manual',
  dedupe_hash TEXT,
  transfer_group_id UUID,
  recurring_rule_id UUID,
  installment_group_id UUID,
  installment_index SMALLINT,
  installment_total SMALLINT,
  is_split_parent BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE transaction_splits (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  note TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE auto_category_rules (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  pattern TEXT NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'contains' CHECK (match_type IN ('contains', 'regex')),
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  priority INTEGER NOT NULL DEFAULT 100,
  hit_count INTEGER NOT NULL DEFAULT 0 CHECK (hit_count >= 0),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE INDEX idx_tx_workspace_occurred ON transactions (workspace_id, occurred_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_tx_workspace_updated ON transactions (workspace_id, updated_at ASC);
CREATE INDEX idx_tx_wallet ON transactions (workspace_id, wallet_id, occurred_at DESC) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_tx_dedupe ON transactions (workspace_id, dedupe_hash) WHERE dedupe_hash IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE child_wallet_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE auto_category_rules ENABLE ROW LEVEL SECURITY;
