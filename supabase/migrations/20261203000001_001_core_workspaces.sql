-- Migration 001: Core user profiles, workspaces, members, and invites.

CREATE TYPE workspace_type AS ENUM ('personal', 'couple', 'family');
CREATE TYPE member_role AS ENUM ('admin', 'co_admin', 'child', 'viewer');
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
  role member_role NOT NULL CHECK (role IN ('co_admin', 'child', 'viewer')),
  assigned_wallet_ids UUID[] NOT NULL DEFAULT '{}',
  created_by UUID NOT NULL REFERENCES auth.users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_members_user ON workspace_members (user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_members_ws ON workspace_members (workspace_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_invites_ws ON workspace_invites (workspace_id);

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_invites ENABLE ROW LEVEL SECURITY;
