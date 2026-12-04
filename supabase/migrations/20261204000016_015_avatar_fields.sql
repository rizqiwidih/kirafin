-- Migration 015: local avatar customization fields.

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS avatar_style TEXT NOT NULL DEFAULT 'animal'
    CHECK (avatar_style IN ('animal', 'food', 'object')),
  ADD COLUMN IF NOT EXISTS avatar_seed TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS avatar_bg TEXT NOT NULL DEFAULT '#7A9A1E';
