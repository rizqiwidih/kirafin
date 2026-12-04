export interface SqliteExecutor {
  execSync: (sql: string) => void;
  getFirstSync: <T>(sql: string) => T | null;
}

const MIGRATION_001_SQL = `
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'personal',
  base_currency TEXT NOT NULL DEFAULT 'IDR',
  payday_day INTEGER NOT NULL DEFAULT 1,
  payday_weekend_shift TEXT NOT NULL DEFAULT 'none',
  budget_needs_pct INTEGER NOT NULL DEFAULT 50,
  budget_wants_pct INTEGER NOT NULL DEFAULT 30,
  budget_savings_pct INTEGER NOT NULL DEFAULT 20,
  emergency_fund_months INTEGER NOT NULL DEFAULT 6,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS wallets (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'IDR',
  opening_balance_minor INTEGER NOT NULL DEFAULT 0,
  cached_balance_minor INTEGER NOT NULL DEFAULT 0,
  credit_limit_minor INTEGER,
  statement_day INTEGER,
  due_day INTEGER,
  institution_code TEXT,
  color_token TEXT NOT NULL DEFAULT 'emerald',
  icon_key TEXT NOT NULL DEFAULT 'wallet',
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS child_wallet_assignments (
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  assigned_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, user_id, wallet_id)
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  tx_kind TEXT NOT NULL,
  budget_bucket TEXT NOT NULL DEFAULT 'wants',
  icon_key TEXT NOT NULL,
  color_token TEXT NOT NULL DEFAULT 'slate',
  is_system INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  counterparty_wallet_id TEXT,
  category_id TEXT,
  type TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'IDR',
  fx_rate_to_base REAL NOT NULL DEFAULT 1,
  base_amount_minor INTEGER NOT NULL,
  fee_minor INTEGER NOT NULL DEFAULT 0,
  adjustment_direction TEXT,
  split_bill_advance_minor INTEGER NOT NULL DEFAULT 0,
  occurred_at TEXT NOT NULL,
  merchant_name TEXT,
  note TEXT,
  source TEXT NOT NULL DEFAULT 'manual',
  dedupe_hash TEXT,
  transfer_group_id TEXT,
  recurring_rule_id TEXT,
  installment_group_id TEXT,
  installment_index INTEGER,
  installment_total INTEGER,
  is_split_parent INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS transaction_splits (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  transaction_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  note TEXT,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS budgets (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  category_id TEXT,
  cycle_key TEXT NOT NULL,
  limit_minor INTEGER NOT NULL,
  alert_threshold_pct INTEGER NOT NULL DEFAULT 80,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS auto_category_rules (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  pattern TEXT NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'contains',
  category_id TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 100,
  hit_count INTEGER NOT NULL DEFAULT 0,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS debts_receivables (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  person_name TEXT NOT NULL,
  principal_minor INTEGER NOT NULL,
  remaining_minor INTEGER NOT NULL,
  due_date TEXT,
  source_transaction_id TEXT,
  note TEXT,
  is_settled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS debt_payments (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  debt_id TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  transaction_id TEXT,
  amount_minor INTEGER NOT NULL,
  paid_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS sync_outbox (
  mutation_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS sync_cursors (
  workspace_id TEXT PRIMARY KEY,
  last_pulled_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tx_ws_occurred ON transactions (workspace_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_ws_wallet ON transactions (workspace_id, wallet_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallets_ws ON wallets (workspace_id);
CREATE INDEX IF NOT EXISTS idx_categories_ws ON categories (workspace_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_budgets_ws_cycle ON budgets (workspace_id, cycle_key);
`;

const MIGRATION_002_SQL = `
CREATE TABLE IF NOT EXISTS workspace_members (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS workspace_invites (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  invite_code TEXT NOT NULL,
  role TEXT NOT NULL,
  assigned_wallet_ids_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ws_members_ws ON workspace_members (workspace_id);
`;

const MIGRATION_003_SQL = `
CREATE TABLE IF NOT EXISTS notification_rules (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  default_wallet_id TEXT,
  tx_type TEXT NOT NULL,
  amount_regex TEXT NOT NULL,
  merchant_regex TEXT,
  include_keywords_json TEXT NOT NULL DEFAULT '[]',
  exclude_keywords_json TEXT NOT NULL DEFAULT '[]',
  is_builtin INTEGER NOT NULL DEFAULT 0,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS notification_drafts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  raw_title TEXT NOT NULL,
  raw_body TEXT NOT NULL,
  parsed_type TEXT NOT NULL,
  parsed_amount_minor INTEGER NOT NULL,
  parsed_merchant TEXT,
  matched_wallet_id TEXT,
  suggested_category_id TEXT,
  dedupe_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed')),
  received_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notif_rules_ws ON notification_rules (workspace_id);
CREATE INDEX IF NOT EXISTS idx_notif_drafts_ws_status ON notification_drafts (workspace_id, status);
`;

const MIGRATION_004_SQL = `
CREATE TABLE IF NOT EXISTS investment_holdings (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  asset_class TEXT NOT NULL,
  symbol TEXT NOT NULL,
  display_name TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 0,
  avg_buy_price_minor INTEGER NOT NULL DEFAULT 0,
  manual_price_minor INTEGER,
  currency_code TEXT NOT NULL DEFAULT 'IDR',
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  linked_wallet_id TEXT,
  name TEXT NOT NULL,
  target_minor INTEGER NOT NULL,
  saved_minor INTEGER NOT NULL DEFAULT 0,
  target_date TEXT,
  is_emergency_fund INTEGER NOT NULL DEFAULT 0,
  icon_key TEXT NOT NULL DEFAULT 'target',
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS bills_subscriptions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  wallet_id TEXT,
  category_id TEXT,
  name TEXT NOT NULL,
  provider TEXT,
  amount_minor INTEGER NOT NULL,
  previous_amount_minor INTEGER,
  billing_day INTEGER NOT NULL,
  cadence TEXT NOT NULL DEFAULT 'monthly',
  remind_days_before_json TEXT NOT NULL DEFAULT '[3,1]',
  next_due_date TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS allocation_pockets (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  percentage_bps INTEGER NOT NULL,
  accumulated_minor INTEGER NOT NULL DEFAULT 0,
  auto_allocate_on_income INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS market_rates (
  symbol TEXT PRIMARY KEY,
  rate REAL NOT NULL,
  source TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gamification_stats (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  current_streak_days INTEGER NOT NULL DEFAULT 0,
  longest_streak_days INTEGER NOT NULL DEFAULT 0,
  last_logged_date TEXT,
  net_worth_tier TEXT NOT NULL DEFAULT 'Beginner',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_holdings_ws ON investment_holdings (workspace_id);
CREATE INDEX IF NOT EXISTS idx_goals_ws ON goals (workspace_id);
CREATE INDEX IF NOT EXISTS idx_bills_ws ON bills_subscriptions (workspace_id);
CREATE INDEX IF NOT EXISTS idx_pockets_ws ON allocation_pockets (workspace_id);
`;

const MIGRATION_005_SQL = `
CREATE TABLE IF NOT EXISTS wallet_groups (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  icon_key TEXT NOT NULL DEFAULT 'folder',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

ALTER TABLE wallets ADD COLUMN wallet_group_id TEXT;
ALTER TABLE wallets ADD COLUMN include_in_total_balance INTEGER NOT NULL DEFAULT 1;
ALTER TABLE wallets ADD COLUMN text_color_mode TEXT NOT NULL DEFAULT 'auto';
ALTER TABLE wallets ADD COLUMN show_name_on_card INTEGER NOT NULL DEFAULT 1;
ALTER TABLE wallets ADD COLUMN show_logo_on_card INTEGER NOT NULL DEFAULT 1;
ALTER TABLE wallets ADD COLUMN emoney_issuer TEXT;
ALTER TABLE wallets ADD COLUMN card_uid_hash TEXT;
ALTER TABLE wallets ADD COLUMN card_last4 TEXT;
ALTER TABLE wallets ADD COLUMN last_nfc_synced_at TEXT;

UPDATE wallets SET include_in_total_balance = 0 WHERE type IN ('credit_card', 'paylater');

CREATE TABLE IF NOT EXISTS wallet_local_media (
  wallet_id TEXT PRIMARY KEY,
  card_image_uri TEXT,
  logo_image_uri TEXT,
  computed_luminance REAL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wallet_groups_ws ON wallet_groups (workspace_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_wallets_group ON wallets (workspace_id, wallet_group_id);
CREATE INDEX IF NOT EXISTS idx_wallets_uid ON wallets (workspace_id, card_uid_hash);
`;

const MIGRATION_006_SQL = `
DROP TABLE IF EXISTS child_wallet_assignments;

ALTER TABLE workspace_invites DROP COLUMN assigned_wallet_ids_json;
UPDATE workspace_invites SET role = 'member';

UPDATE workspace_members
SET role = CASE WHEN role = 'admin' THEN 'owner' ELSE 'member' END;

UPDATE workspace_members
SET role = 'member'
WHERE role = 'owner'
  AND deleted_at IS NULL
  AND id NOT IN (
    SELECT id FROM (
      SELECT id, ROW_NUMBER() OVER (
        PARTITION BY workspace_id ORDER BY joined_at, id
      ) AS rn
      FROM workspace_members
      WHERE role = 'owner' AND deleted_at IS NULL
    ) ranked
    WHERE ranked.rn = 1
  );

UPDATE workspace_members
SET role = 'owner'
WHERE deleted_at IS NULL
  AND id IN (
    SELECT id FROM (
      SELECT id, ROW_NUMBER() OVER (
        PARTITION BY workspace_id ORDER BY joined_at, id
      ) AS rn
      FROM workspace_members
      WHERE deleted_at IS NULL
    ) ranked
    WHERE ranked.rn = 1
  )
  AND workspace_id NOT IN (
    SELECT workspace_id FROM workspace_members
    WHERE role = 'owner' AND deleted_at IS NULL
  );
`;

const MIGRATION_007_SQL = `
CREATE TABLE IF NOT EXISTS couple_loans (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  lender_user_id TEXT NOT NULL,
  borrower_user_id TEXT NOT NULL,
  principal_minor INTEGER NOT NULL,
  remaining_minor INTEGER NOT NULL,
  due_date TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE TABLE IF NOT EXISTS couple_loan_payments (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  loan_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  paid_at TEXT NOT NULL,
  transaction_id TEXT,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE INDEX IF NOT EXISTS idx_couple_loans_ws ON couple_loans (workspace_id, status);
CREATE INDEX IF NOT EXISTS idx_couple_loan_payments_loan ON couple_loan_payments (loan_id);
`;

const MIGRATION_008_SQL = `
CREATE TABLE IF NOT EXISTS credit_card_statements (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  cycle_key TEXT NOT NULL,
  statement_minor INTEGER NOT NULL,
  minimum_due_minor INTEGER NOT NULL,
  close_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  paid_at TEXT,
  payment_transaction_id TEXT,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_card_statement_cycle
  ON credit_card_statements (wallet_id, cycle_key);
`;

const MIGRATION_009_SQL = `
CREATE TABLE IF NOT EXISTS duplicate_dismissals (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  signature TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'pair',
  transaction_id TEXT,
  dismissed_by TEXT,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_duplicate_dismissal_signature
  ON duplicate_dismissals (workspace_id, signature);
`;

const MIGRATION_010_SQL = `
CREATE TABLE IF NOT EXISTS emoney_terminals (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  terminal_id TEXT NOT NULL,
  label TEXT NOT NULL,
  category_id TEXT,
  last_seen_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by_device_id TEXT NOT NULL DEFAULT 'local'
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_emoney_terminal
  ON emoney_terminals (workspace_id, terminal_id);
`;

const MIGRATION_011_SQL = `
CREATE TABLE IF NOT EXISTS notification_raw_drafts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  app_label TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  dedupe_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  received_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_raw_drafts_ws ON notification_raw_drafts (workspace_id, status);
`;

const MIGRATION_012_SQL = `
CREATE TABLE IF NOT EXISTS monthly_evaluation_notes (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  month_key TEXT NOT NULL,
  note TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_monthly_note_ws_month
  ON monthly_evaluation_notes (workspace_id, month_key);
`;

const MIGRATION_013_SQL = `
CREATE TABLE IF NOT EXISTS notification_app_settings (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  app_label TEXT,
  kind TEXT NOT NULL DEFAULT 'other',
  is_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_app_ws_pkg
  ON notification_app_settings (workspace_id, package_name);
`;

const MIGRATIONS: readonly { readonly version: number; readonly sql: string }[] = [
  { version: 1, sql: MIGRATION_001_SQL },
  { version: 2, sql: MIGRATION_002_SQL },
  { version: 3, sql: MIGRATION_003_SQL },
  { version: 4, sql: MIGRATION_004_SQL },
  { version: 5, sql: MIGRATION_005_SQL },
  { version: 6, sql: MIGRATION_006_SQL },
  { version: 7, sql: MIGRATION_007_SQL },
  { version: 8, sql: MIGRATION_008_SQL },
  { version: 9, sql: MIGRATION_009_SQL },
  { version: 10, sql: MIGRATION_010_SQL },
  { version: 11, sql: MIGRATION_011_SQL },
  { version: 12, sql: MIGRATION_012_SQL },
  { version: 13, sql: MIGRATION_013_SQL },
];

// Splits a migration script on statement boundaries while ignoring `;` inside
// string literals and comments.
function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inString = false;
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      if (inString && sql[i + 1] === "'") {
        current += "''";
        i += 1;
        continue;
      }
      inString = !inString;
      current += ch;
      continue;
    }
    if (ch === ';' && !inString) {
      if (current.trim()) statements.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

function columnExists(sqlite: SqliteExecutor, table: string, column: string): boolean {
  return Boolean(
    sqlite.getFirstSync<{ name: string }>(
      `SELECT name FROM pragma_table_info('${table}') WHERE name = '${column}'`,
    ),
  );
}

// SQLite lacks `ADD COLUMN IF NOT EXISTS`; skip columns that already exist so a
// migration interrupted by the old runner can be replayed safely.
function execMigrationSql(sqlite: SqliteExecutor, sql: string): void {
  for (const statement of splitSqlStatements(sql)) {
    const addColumn = /^ALTER\s+TABLE\s+([A-Za-z_]\w*)\s+ADD\s+COLUMN\s+([A-Za-z_]\w*)/i.exec(
      statement,
    );
    if (addColumn?.[1] && addColumn[2] && columnExists(sqlite, addColumn[1], addColumn[2])) {
      continue;
    }
    const dropColumn = /^ALTER\s+TABLE\s+([A-Za-z_]\w*)\s+DROP\s+COLUMN\s+([A-Za-z_]\w*)/i.exec(
      statement,
    );
    if (dropColumn?.[1] && dropColumn[2] && !columnExists(sqlite, dropColumn[1], dropColumn[2])) {
      continue;
    }
    sqlite.execSync(statement);
  }
}

export function runSqliteMigrations(sqlite: SqliteExecutor): void {
  sqlite.execSync('PRAGMA journal_mode = WAL;');
  sqlite.execSync('PRAGMA foreign_keys = ON;');

  const row = sqlite.getFirstSync<{ user_version: number }>('PRAGMA user_version;');
  let currentVersion = row?.user_version ?? 0;

  for (const migration of MIGRATIONS) {
    if (migration.version <= currentVersion) continue;
    sqlite.execSync('BEGIN;');
    try {
      execMigrationSql(sqlite, migration.sql);
      sqlite.execSync(`PRAGMA user_version = ${migration.version};`);
      sqlite.execSync('COMMIT;');
      currentVersion = migration.version;
    } catch (err) {
      try {
        sqlite.execSync('ROLLBACK;');
      } catch {
        // The transaction may already be gone; surface the original error.
      }
      throw err;
    }
  }
}
