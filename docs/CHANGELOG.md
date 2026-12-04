# Changelog: Kirafin

All notable changes to Kirafin are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Milestone 0 monorepo foundation (`pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `biome.json`, `.gitignore`, `.env.example`, MIT `LICENSE`).
- `@kirafin/core` package with strict TypeScript config, Vitest setup, core domain schemas/constants, and initial unit tests.
- `@kirafin/ui` package with WCAG AA Light and Dark themes, typography, spacing, radii, motion tokens, and automated contrast verification tests.
- `@kirafin/mobile` Expo SDK 55 + Expo Router scaffold with `app.config.ts`, `.env.example`, and Zod runtime env validation.
- `@kirafin/web` Next.js 16 App Router + Tailwind CSS v4 PWA scaffold with `.env.example`, Zod runtime env validation, Light/Dark theme toggle, and masked balance default (`••••••`).
- `supabase/` baseline (`config.toml`, `migrations/20261203000000_init_extensions.sql`, `functions/_shared/cors.ts`, `functions/_shared/errors.ts`, `functions/deno.json`, `seed.sql`).
- GitHub Actions CI/CD workflows (`.github/workflows/ci.yml`, `android-apk.yml`, `supabase-check.yml`).

### Changed

- Workspace roles are now exactly `owner` and `member`; the child/viewer model, child wallet assignments, and role selection on invites are removed (ADR-13, supersedes ADR-05).
- Design system replaced with the SAVVR visual language: light default, lime accent, Space Grotesk, pill/sheet/card/control radii, WCAG AA text pairs.
- Invite redemption joins as `member` and returns `409 ALREADY_MEMBER` for an existing member instead of consuming a use.
- Account deletion is atomic and transfers an owned shared workspace to the earliest remaining member.

### Added (SAVVR parity rewrite)

- Couple loans and repayments, credit card statements, duplicate dismissal, owner-only category merge, e-money terminal mapping, local avatar, dedicated streak screen, and couple hub/review/wallet views.
- Public KPR and 50/30/20 calculators with SAVVR test vectors, plus install, privacy, terms, and delete-account public pages.
- Postgres migration/RLS harness (`scripts/db-test.sh`), `postgres-harness` CI job, `delete_account` RPC test, and sync pull support for the new tables.

### Removed

- `child`/`viewer` roles, `child_wallet_assignments`, `workspace_invites.assigned_wallet_ids`, and the admin/co-admin role picker.

### Planned

- Milestone 0: Monorepo scaffolding (`apps/mobile`, `apps/web`, `packages/core`, `packages/ui`, `supabase/`) and GitHub Actions CI + Android APK workflows.
- Milestone 1: Core offline ledger, calculator keypad, multi-wallet, 50/30/20 budgeting, Safe-to-Spend, split transactions/bills, transfer auto-detection, quick reconcile, and mobile PIN + Biometric lock.
- Milestone 2: Supabase PostgreSQL migrations, RLS role enforcement (`admin`, `co_admin`, `child`, `viewer`), Email + Google auth, multi-workspace switching, and invite Code/Link/QR onboarding.
- Milestone 3: Android Notification Listener (Indonesian banks/e-wallets + custom regex builder), local ML Kit OCR & OS Speech-to-Text fallbacks, Android Share Intent, and Home Screen Widget.
- Milestone 4: Encrypted Admin-managed OpenAI-compatible Custom AI Provider (Kira), dynamic `/models` discovery, Vision-to-OCR fallback, AI Privacy Mode, and bilingual (`id`/`en`) 5-persona copywriting system.
- Milestone 5: Investments & multi-currency tracking, cashflow forecasting, 0 to 100 Financial Health Score, Latte Factor leak detector, Subscriptions/Bills tracker, dynamic Emergency Fund, Zakat/Charity/Tax pockets, gamification, and multi-format Import/Export.
- Milestone 6: Companion Web PWA polish, full QA/security audit, and `v1.0.0` public MIT release.

## [0.0.1-docs] - 2026-12-03

### Added

- Complete 24-file English product, architecture, database, API, security, AI prompt, design system, UI, user flow, copywriting, style guide, testing, deployment, and roadmap documentation suite for Kirafin (MIT open source).
- Mathematically verified WCAG AA Light Mode and Dark Mode color palettes for `@kirafin/ui`.
- Bilingual (`id`/`en`) five-persona copywriting matrix (`silly`, `professional`, `formal_brief`, `casual_friendly`, `toxic`) and Kira AI prompt contracts.
- Cross-session progress/context tracking (`docs/PROGRESS.md`), lessons/known issues registry (`docs/LESSONS.md`), and AI agent instructions (`AGENTS.md`).
