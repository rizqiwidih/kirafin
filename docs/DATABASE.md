# Database Specification: Kirafin

Kirafin uses **Supabase PostgreSQL 15+** as its canonical synced datastore, mirrored locally in **Expo SQLite (Drizzle ORM)** on mobile and **Dexie (IndexedDB)** on web.

## 1. Core Data Modeling Rules

1. **Client-generated UUIDv7 primary keys:** enables offline creation without round-trips and keeps B-tree indexes time-ordered.
2. **Integer minor-unit money:** all amounts use `BIGINT` (`amount_minor`). `IDR` and `JPY` store whole units (exponent `0`); `USD`, `SGD`, `EUR`, and `MYR` store cents (exponent `2`). Never use `FLOAT` or `REAL` for money.
3. **Soft deletes for sync:** synced tables include `updated_at TIMESTAMPTZ NOT NULL`, `deleted_at TIMESTAMPTZ`, `version INTEGER NOT NULL DEFAULT 1`, and `updated_by_device_id TEXT NOT NULL`.
4. **No private wallets inside shared workspaces:** every wallet belongs strictly to its `workspace_id`. Users keep personal money separate by switching to their Personal workspace.
5. **No audit log table:** intentionally omitted per product specification.
6. **Child wallet scoping:** members with role `child` can only read and create/edit transactions on wallets explicitly mapped to them in `child_wallet_assignments`.

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o{ workspace_members : joins
    workspaces ||--o{ workspace_members : contains
    workspaces ||--o{ workspace_invites : issues
    workspaces ||--o| workspace_ai_configs : configures
    workspaces ||--o{ wallets : owns
    workspace_members ||--o{ child_wallet_assignments : assigned
    wallets ||--o{ child_wallet_assignments : grants
    wallets ||--o{ transactions : holds
    categories ||--o{ transactions : classifies
    transactions ||--o{ transaction_splits : splits
    workspaces ||--o{ budgets : tracks
    workspaces ||--o{ recurring_rules : schedules
    workspaces ||--o{ bills_subscriptions : monitors
    workspaces ||--o{ goals : saves_for
    workspaces ||--o{ debts_receivables : tracks
    debts_receivables ||--o{ debt_payments : settles
    wallets ||--o{ investment_holdings : tracks
    workspaces ||--o{ allocation_pockets : reserves
    workspaces ||--o{ auto_category_rules : matches
    workspaces ||--o{ notification_rules : parses
```

## 3. PostgreSQL Schema (`supabase/migrations/`)

### 3.1 Users, Preferences & Workspaces

```sql
CREATE TYPE workspace_type AS ENUM ('personal', 'couple', 'family');
CREATE TYPE member_role AS ENUM ('owner', 'member');
CREATE TYPE tone_persona AS ENUM ('silly', 'professional', 'formal_brief', 'casual_friendly', 'toxic');

CREATE TABLE user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  locale_mode TEXT NOT NULL DEFAULT 'system' CHECK (locale_mode IN ('system', 'id', 'en')),
  tone_persona tone_persona NOT NULL DEFAULT 'casual_friendly',
  theme_mode TEXT NOT NULL DEFAULT 'system' CHECK (theme_mode IN ('system', 'dark', 'light')),
  gamification_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE workspaces (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  type workspace_type NOT NULL DEFAULT 'personal',
  base_currency CHAR(3) NOT NULL DEFAULT 'IDR',
  payday_day SMALLINT NOT NULL DEFAULT 1 CHECK (payday_day BETWEEN 1 AND 31),
  payday_weekend_shift TEXT NOT NULL DEFAULT 'none' CHECK (payday_weekend_shift IN ('none', 'previous_friday', 'next_monday')),
  budget_needs_pct SMALLINT NOT NULL DEFAULT 50 CHECK (budget_needs_pct BETWEEN 0 AND 100),
  budget_wants_pct SMALLINT NOT NULL DEFAULT 30 CHECK (budget_wants_pct BETWEEN 0 AND 100),
  budget_savings_pct SMALLINT NOT NULL DEFAULT 20 CHECK (budget_savings_pct BETWEEN 0 AND 100),
  emergency_fund_months SMALLINT NOT NULL DEFAULT 6 CHECK (emergency_fund_months IN (3, 6, 9, 12)),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server',
  CONSTRAINT budget_split_total_100 CHECK (budget_needs_pct + budget_wants_pct + budget_savings_pct = 100)
);

CREATE TABLE workspace_members (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role member_role NOT NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (workspace_id, user_id)
);

CREATE TABLE workspace_invites (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  invite_code TEXT NOT NULL UNIQUE,
  role member_role NOT NULL DEFAULT 'member' CHECK (role = 'member'),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 3.2 Encrypted Workspace AI Configuration (Admin-Only Write, Proxy-Only Decrypt)

```sql
CREATE TABLE workspace_ai_configs (
  workspace_id UUID PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  base_url TEXT NOT NULL,
  encrypted_api_key TEXT NOT NULL,       -- AES-256-GCM base64 ciphertext
  encryption_iv TEXT NOT NULL,           -- 96-bit random IV base64
  encryption_tag TEXT NOT NULL,          -- 128-bit GCM auth tag base64
  api_key_last4 TEXT NOT NULL,           -- Safe display suffix (e.g. "...4f9a")
  model_id TEXT NOT NULL,
  privacy_mode BOOLEAN NOT NULL DEFAULT TRUE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID NOT NULL REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Direct client `SELECT` on `encrypted_api_key`, `encryption_iv`, and `encryption_tag` is revoked via column privileges and a safe view `workspace_ai_config_public` exposing only `workspace_id`, `base_url`, `api_key_last4`, `model_id`, `privacy_mode`, `is_enabled`, and `updated_at`.

### 3.3 Wallets, Wallet Groups, Child Assignments & Investments

```sql
CREATE TYPE wallet_type AS ENUM ('cash', 'bank', 'e_wallet', 'credit_card', 'paylater', 'e_money', 'investment');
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

CREATE TABLE wallets (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  wallet_group_id UUID REFERENCES wallet_groups(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  type wallet_type NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'IDR',
  opening_balance_minor BIGINT NOT NULL DEFAULT 0,
  cached_balance_minor BIGINT NOT NULL DEFAULT 0,
  include_in_total_balance BOOLEAN NOT NULL DEFAULT TRUE, -- Defaults FALSE for credit_card & paylater
  credit_limit_minor BIGINT,
  statement_day SMALLINT CHECK (statement_day BETWEEN 1 AND 31),
  due_day SMALLINT CHECK (due_day BETWEEN 1 AND 31),
  institution_code TEXT,                 -- e.g. 'bca', 'gopay', 'jago', 'kredivo' for preset/notification matching
  color_token TEXT NOT NULL DEFAULT 'emerald',
  icon_key TEXT NOT NULL DEFAULT 'wallet',
  text_color_mode wallet_text_color_mode NOT NULL DEFAULT 'auto',
  show_name_on_card BOOLEAN NOT NULL DEFAULT TRUE,
  show_logo_on_card BOOLEAN NOT NULL DEFAULT TRUE,
  emoney_issuer emoney_issuer,           -- Populated when type = 'e_money'
  card_uid_hash TEXT,                    -- SHA-256 hash of NFC card UID/PAN for matching without storing raw PAN
  card_last4 CHAR(4),                    -- Masked display suffix for e-money / bank card identification
  last_nfc_synced_at TIMESTAMPTZ,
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

CREATE TYPE asset_class AS ENUM ('gold', 'silver', 'stock', 'etf', 'mutual_fund', 'bond', 'crypto', 'forex');

CREATE TABLE investment_holdings (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  asset_class asset_class NOT NULL,
  symbol TEXT NOT NULL,                  -- e.g. 'GOLD:XAU_IDR_GRAM', 'SILVER:XAG_IDR_GRAM', 'BBCA.JK', 'CRYPTO:BTC_IDR'
  display_name TEXT NOT NULL,
  quantity NUMERIC(20, 8) NOT NULL DEFAULT 0,
  avg_buy_price_minor BIGINT NOT NULL DEFAULT 0,
  manual_price_minor BIGINT,             -- Overrides live API rate when non-null
  currency_code CHAR(3) NOT NULL DEFAULT 'IDR',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);
```

> **Migration 006 / Local Schema v5 Note:** `wallet_groups`, new `wallet_type` values (`paylater`, `e_money`), new `asset_class` values (`silver`, `etf`, `bond`), new `tx_source` value (`nfc_emoney`), and `wallets` appearance/NFC columns are added cleanly in `supabase/migrations/006_wallets_cards_emoney_assets.sql` alongside Drizzle SQLite v5 (`MIGRATION_005_SQL`) and Dexie IndexedDB v5.

### 3.4 Categories, Smart Rules & Transactions

```sql
CREATE TYPE tx_type AS ENUM ('expense', 'income', 'transfer', 'adjustment');
CREATE TYPE budget_bucket AS ENUM ('needs', 'wants', 'savings', 'none');
CREATE TYPE tx_source AS ENUM ('manual', 'notification_auto', 'notification_draft', 'voice_local', 'voice_ai', 'receipt_ocr', 'receipt_ai', 'import_csv', 'import_xlsx', 'import_pdf', 'share_intent', 'nfc_emoney', 'recurring', 'reconcile');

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
  counterparty_wallet_id UUID REFERENCES wallets(id) ON DELETE RESTRICT, -- Populated for 'transfer'
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  type tx_type NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency_code CHAR(3) NOT NULL DEFAULT 'IDR',
  fx_rate_to_base NUMERIC(18, 8) NOT NULL DEFAULT 1,
  base_amount_minor BIGINT NOT NULL CHECK (base_amount_minor > 0),
  fee_minor BIGINT NOT NULL DEFAULT 0,
  occurred_at TIMESTAMPTZ NOT NULL,
  merchant_name TEXT,
  note TEXT,
  source tx_source NOT NULL DEFAULT 'manual',
  dedupe_hash TEXT,                      -- SHA-256 of normalized notification/import signature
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
  pattern TEXT NOT NULL,                 -- Keyword or regex matched against merchant/note
  match_type TEXT NOT NULL DEFAULT 'contains' CHECK (match_type IN ('contains', 'regex')),
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  priority INTEGER NOT NULL DEFAULT 100,
  hit_count INTEGER NOT NULL DEFAULT 0,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);
```

### 3.5 Budgets, Recurring Bills, Goals, Debts, Pockets & Gamification

```sql
CREATE TABLE budgets (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id) ON DELETE CASCADE, -- NULL = overall cycle budget
  cycle_key TEXT NOT NULL,               -- e.g. '2026-12'
  limit_minor BIGINT NOT NULL CHECK (limit_minor >= 0),
  alert_threshold_pct SMALLINT NOT NULL DEFAULT 80 CHECK (alert_threshold_pct BETWEEN 1 AND 100),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server',
  UNIQUE (workspace_id, category_id, cycle_key)
);

CREATE TABLE recurring_rules (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  type tx_type NOT NULL CHECK (type IN ('expense', 'income', 'transfer')),
  title TEXT NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  cadence TEXT NOT NULL CHECK (cadence IN ('daily', 'weekly', 'biweekly', 'monthly', 'yearly')),
  next_run_at TIMESTAMPTZ NOT NULL,
  auto_post BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE bills_subscriptions (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  wallet_id UUID REFERENCES wallets(id) ON DELETE SET NULL,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  provider TEXT,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  previous_amount_minor BIGINT,          -- Enables automatic price-hike detection
  billing_day SMALLINT NOT NULL CHECK (billing_day BETWEEN 1 AND 31),
  cadence TEXT NOT NULL DEFAULT 'monthly' CHECK (cadence IN ('monthly', 'quarterly', 'yearly')),
  remind_days_before SMALLINT[] NOT NULL DEFAULT '{3,1}',
  next_due_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE goals (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  linked_wallet_id UUID REFERENCES wallets(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  target_minor BIGINT NOT NULL CHECK (target_minor > 0),
  saved_minor BIGINT NOT NULL DEFAULT 0 CHECK (saved_minor >= 0),
  target_date DATE,
  is_emergency_fund BOOLEAN NOT NULL DEFAULT FALSE,
  icon_key TEXT NOT NULL DEFAULT 'target',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE debts_receivables (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('debt', 'receivable')),
  person_name TEXT NOT NULL,
  principal_minor BIGINT NOT NULL CHECK (principal_minor > 0),
  remaining_minor BIGINT NOT NULL CHECK (remaining_minor >= 0),
  due_date DATE,
  source_transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL, -- Linked when created via Split Bill
  note TEXT,
  is_settled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE debt_payments (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  debt_id UUID NOT NULL REFERENCES debts_receivables(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  paid_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE allocation_pockets (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('zakat', 'charity', 'tax', 'custom')),
  name TEXT NOT NULL,
  percentage_bps INTEGER NOT NULL CHECK (percentage_bps BETWEEN 0 AND 10000), -- 250 = 2.50%
  accumulated_minor BIGINT NOT NULL DEFAULT 0,
  auto_allocate_on_income BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE notification_rules (
  id UUID PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  package_name TEXT NOT NULL,            -- e.g. 'com.bca', 'com.gojek.app'
  provider_name TEXT NOT NULL,
  default_wallet_id UUID REFERENCES wallets(id) ON DELETE SET NULL,
  tx_type tx_type NOT NULL CHECK (tx_type IN ('expense', 'income', 'transfer')),
  amount_regex TEXT NOT NULL,
  merchant_regex TEXT,
  include_keywords TEXT[] NOT NULL DEFAULT '{}',
  exclude_keywords TEXT[] NOT NULL DEFAULT '{}',
  is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'server'
);

CREATE TABLE market_rates (
  symbol TEXT PRIMARY KEY,               -- e.g. 'FX:USD_IDR', 'GOLD:XAU_IDR_GRAM', 'CRYPTO:BTC_IDR'
  rate NUMERIC(20, 8) NOT NULL,
  source TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE gamification_stats (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  current_streak_days INTEGER NOT NULL DEFAULT 0,
  longest_streak_days INTEGER NOT NULL DEFAULT 0,
  last_logged_date DATE,
  net_worth_tier TEXT NOT NULL DEFAULT 'beginner',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, workspace_id)
);
```

### 3.6 SAVVR Parity Tables (migrations `010`-`016`)

All tables follow the sync conventions: UUID primary key, `updated_at`, `deleted_at`, `version`, `updated_by_device_id`, RLS enabled, and owner/member policies.

| Table | Key columns | Purpose |
| --- | --- | --- |
| `couple_loans` | `workspace_id`, `lender_user_id`, `borrower_user_id`, `principal_minor`, `remaining_minor`, `due_date`, `note`, `status` | Tracking-only loans between members; never changes a wallet balance. |
| `couple_loan_payments` | `loan_id`, `amount_minor`, `paid_at`, `transaction_id` | Partial or full repayments. |
| `credit_card_statements` | `wallet_id`, `cycle_key`, `statement_minor`, `minimum_due_minor`, `close_date`, `due_date`, `paid_at`, `payment_transaction_id`, unique `(wallet_id, cycle_key)` | Statement cycle and payment state. |
| `duplicate_dismissals` | `workspace_id`, `signature`, `kind`, `transaction_id`, `dismissed_by`, unique `(workspace_id, signature)` | Dismissed duplicate suggestions. |
| `emoney_terminals` | `workspace_id`, `terminal_id`, `label`, `category_id`, `last_seen_at`, unique `(workspace_id, terminal_id)` | Terminal id to label and category mapping. |

Additional changes:

- `user_profiles` gains `avatar_style` (`animal`/`food`/`object`), `avatar_seed`, and `avatar_bg` for locally rendered avatars.
- `workspace_ai_configs.updated_by` becomes nullable with `ON DELETE SET NULL`.
- `public.merge_categories(source_id, target_id)` moves transactions, splits, budgets, rules, recurring rules, and bills to the target, then soft-deletes the source. Owner-only, `SECURITY DEFINER`.
- `public.delete_account(p_user_id)` revokes invites, transfers or retires owned workspaces, and deletes the auth user in one transaction. Execute is granted to `service_role` only; the Edge Function passes the authenticated user id.
- Local mirrors: SQLite v6-v10 and Dexie v6-v10, with outbox entries for every new table and natural-key upsert targets for statements, dismissals, terminals, and workspace members.

## 4. Local-Only Tables (SQLite / Dexie, Never Synced)

1. **`sync_outbox`:** `(mutation_id TEXT PRIMARY KEY, workspace_id TEXT, table_name TEXT, record_id TEXT, operation TEXT, payload_json TEXT, created_at TEXT, retry_count INTEGER, last_error TEXT)`
2. **`sync_cursors`:** `(workspace_id TEXT PRIMARY KEY, last_pulled_at TEXT)`
3. **`notification_drafts` (Android local):** `(id TEXT PRIMARY KEY, workspace_id TEXT, package_name TEXT, raw_title TEXT, raw_body TEXT, parsed_type TEXT, parsed_amount_minor INTEGER, parsed_merchant TEXT, matched_wallet_id TEXT, suggested_category_id TEXT, dedupe_hash TEXT UNIQUE, status TEXT CHECK (status IN ('pending', 'approved', 'dismissed')), received_at TEXT)`
4. **`wallet_local_media` (On-device only, never uploaded to Supabase Storage):** `(wallet_id TEXT PRIMARY KEY, card_image_uri TEXT, logo_image_uri TEXT, computed_luminance REAL, updated_at TEXT)` stores local cropped `1260 x 794` card backgrounds and `256 x 256` custom logos plus precomputed relative luminance for `text_color_mode = 'auto'` contrast resolution. Cleared automatically on sign-out or wallet deletion.

## 5. Key Indexes

- `idx_tx_workspace_occurred`: `(workspace_id, occurred_at DESC) WHERE deleted_at IS NULL`
- `idx_tx_workspace_updated`: `(workspace_id, updated_at ASC)` for fast delta pulls
- `idx_tx_wallet`: `(workspace_id, wallet_id, occurred_at DESC) WHERE deleted_at IS NULL`
- `idx_tx_dedupe`: `UNIQUE (workspace_id, dedupe_hash) WHERE dedupe_hash IS NOT NULL AND deleted_at IS NULL`
- `idx_members_user`: `(user_id) WHERE deleted_at IS NULL`

## 6. Row Level Security (RLS) Policy Rules

Every table enables `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`. Helper SQL functions (`SECURITY DEFINER`, `STABLE`):

```sql
CREATE OR REPLACE FUNCTION public.get_workspace_role(ws_id UUID)
RETURNS member_role
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT role FROM public.workspace_members
  WHERE workspace_id = ws_id AND user_id = auth.uid() AND deleted_at IS NULL
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.can_access_wallet(ws_id UUID, w_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT public.get_workspace_role(ws_id) IS NOT NULL;
$$;
```

### Enforcement Summary

- **`wallets`, `categories`, `transactions`, `transaction_splits`, `budgets`, `auto_category_rules`, `recurring_rules`, `bills_subscriptions`, `goals`, `debts_receivables`, `debt_payments`, `investment_holdings`, `allocation_pockets`, `notification_rules`, `wallet_groups` SELECT / WRITE:** any active workspace member (`public.get_workspace_role(workspace_id) IS NOT NULL`). Every member sees every wallet in the workspace.
- **`workspace_ai_configs` INSERT / UPDATE / DELETE:** `public.is_workspace_owner(workspace_id)` only; raw ciphertext columns revoked from `authenticated` role (written and read exclusively via Edge Functions).
- **`workspaces` UPDATE / DELETE:** owner only.
- **`workspace_members` & `workspace_invites` WRITE:** owner only (plus `invite-redeem` Edge Function using service role after token validation).
- **Single owner invariant:** partial unique index `uq_workspace_single_owner` plus the `trg_workspace_members_keep_owner` trigger, which rejects demoting or deleting the last active owner. The service role may cross a transient zero-owner state during account-deletion transfer.
- **Authorship:** `workspaces.created_by`, `transactions.created_by`, and `workspace_invites.created_by` are nullable with `ON DELETE SET NULL`, so deleting an auth user keeps shared ledger history.
