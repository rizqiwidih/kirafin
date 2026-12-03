-- Milestone 0 baseline extensions required by UUID, encryption, and text search migrations.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
