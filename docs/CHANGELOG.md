# Changelog: Kirafin

All notable changes to Kirafin are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Migration 11-13 definitions and migration-module check. Sheet max-height/internal scroll and Settings focus refresh.
- Settings notification status refresh on foreground.
- Settings notification status and monitored-app count.
- Debt, investment, and weekly-summary reminder toggles.
- All-installed-apps notification picker with local selections and raw-draft fallback.
- Budget floating summary sheet. Reports custom header, month navigation, floating summary sheet, evaluation note, tabs, category/budget summaries, month calendar, and monthly evaluation notes.
- Local raw notification drafts, transaction draft banner, kind chips, and raw-draft review.
- Wallet card flip, stacked card treatment, Home balance/card header, floating activity sheet with summary cards, preserving the V2 palette.

### Fixed

- Re-login bootstrap pruning, owner-only workspace deletion with last-workspace protection, SAVVR-style notification app picker, base-currency totals, transaction authorship trigger, invite rollback, and atomic draft approval.

## [1.0.4] - 2026-12-04

### Changed

- Visual V2: dark violet canvas, Sora and Instrument Serif, 5-point grid, 24/32/16/999 radii, motion tokens, and the scoped dashboard balance eye.
- Hardening pass: owner-only category merge, immutable workspace authorship, stale-write LWW guard, paged sync with failure-safe cursors, complete web pull tables, authenticated `created_by` rewrite, split-aware budgeting, local-date cycles, and safer card statements/receipts.

### Fixed

- Security and data-integrity defects in Supabase RLS, edge functions, mobile auth/PIN, SQLite migrations, web imports, and cashflow reports. See the full list below.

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

- Visual V2: dark violet canvas, Sora and Instrument Serif, 5-point grid, 24/32/16/999 radii, and motion tokens. Layout and flow deltas are specified in `docs/superpowers/specs/2026-12-04-visual-v2-design.md`.
- Balance visibility is scoped to the dashboard hero; the eye no longer masks transaction, budget, wallet, planning, report, or scan amounts. Web page controls mask only the page summary total.
- Visual V2 primitives and screens: `BalanceCard`, `ActionPill`, `TransactionRow`, `ScreenHeader`/`SectionHeader`/`StatCard`, `SegmentedControl`, `FilterSheet`, `AreaChart`, `BarChart`, `ArcGauge`, `ScoreRing`. Dashboard, budget, reports, wallets, AI, settings, onboarding, profile, legal, couple, statement, quick-add, auth, workspace, and the web shell plus 18 pages now use the system.
- Workspace roles are now exactly `owner` and `member`; the child/viewer model, child wallet assignments, and role selection on invites are removed (ADR-13, supersedes ADR-05).
- The earlier SAVVR visual language (light default, lime accent, Space Grotesk) is superseded by Visual V2; SAVVR behaviour and flows remain.
- Invite redemption joins as `member` and returns `409 ALREADY_MEMBER` for an existing member instead of consuming a use.
- Account deletion is atomic and transfers an owned shared workspace to the earliest remaining member.

### Added (SAVVR parity rewrite)

- Couple loans and repayments, credit card statements, duplicate dismissal, owner-only category merge, e-money terminal mapping, local avatar, dedicated streak screen, and couple hub/review/wallet views.
- Public KPR and 50/30/20 calculators with SAVVR test vectors, plus install, privacy, terms, and delete-account public pages.
- Postgres migration/RLS harness (`scripts/db-test.sh`), `postgres-harness` CI job, `delete_account` RPC test, and sync pull support for the new tables.

### Fixed (hardening pass, 2026-12-04)

- Security: `merge_categories` requires an authenticated owner and is no longer executable by `anon`; `workspaces.created_by` is immutable except for the account-deletion transfer; workspace cascade deletion no longer trips the last-owner trigger; `transaction_splits` must reference a transaction in the same workspace; AI config/models functions require the `owner` role.
- Workspaces can be deleted from the switcher (owner, with confirmation; the last workspace is protected); login no longer leaves a duplicate bootstrap workspace because bootstrap outbox rows are excluded from the "effectively empty" check.
- Notification capture now has the SAVVR-style app picker: search, provider tiles with selection badges, monitored count, wallet mapping, revoke consent, and open Android settings.
- Totals exclude archived and non-base-currency wallets instead of adding raw minor units across currencies; transaction authorship is forced to `auth.uid()`; invite use is rolled back when membership creation fails; draft approval runs in one transaction.
- AI rate limiting is keyed per authenticated member and runs after the membership check, so a stranger cannot exhaust a workspace bucket.
- Web pull includes `workspace_members`, so joined members no longer disappear after sync.
- SSRF: bracketed/mapped IPv6 is canonicalized, private/reserved ranges are rejected, and DNS resolution failures fail closed.
- Auth: invite redemption rejects soft-deleted workspaces; the mobile auth callback accepts only the configured scheme with PKCE `code` or `token_hash`+type (implicit tokens rejected).
- Sync: pulls page by `(updated_at, id)` until fewer than 500 rows and never advance the cursor on a failed table; web pulls `transaction_splits`, goals, bills, pockets, holdings, and debt payments with dependency-ordered outbox push; the LWW trigger rejects stale updates.
- Startup: partial cloud environment variables now fail fast, while fully offline builds still boot.
- Web data: the `local-owner` sentinel is rewritten to the authenticated Supabase user at push; creator membership and invites persist through the outbox; imports skip duplicate `dedupeHash` rows, select a wallet, and surface errors; a different account wipes the previous Dexie data; health-score inputs use per-category spend, goals, needs, and debt payments; `next` paths reject encoded/backslash host escapes.
- Mobile data: split-aware budget/report aggregation; split-safe workspace emptiness check and orphan-free prune; notification drafts skip duplicate dedupe hashes; card-statement payments are idempotent; SQLite migrations run per-migration transactions with idempotent ALTERs; transactions use wallet currency and reject missing FX rates; new wallets are restricted to the workspace base currency.
- Time/date: cycle and month filters use the workspace local date; `paydayWeekendShift` reaches every cycle caller; couple spend is cycle-scoped; remaining outbox tables push in dependency order; corrupt outbox payloads no longer block later mutations; Android versionCode is derived from the app version.
- Statements/forecast/receipts: card transfers subtract only when paying into the card (cash advances add, unknown directions are ignored); statement due dates are day-of-month and minimums are currency-aware; forecast bills/rules anchored on the 31st fall on month-end; receipt totals that already include the admin fee are no longer double-counted, and transfer proofs require a destination wallet.

### Removed

- `child`/`viewer` roles, `child_wallet_assignments`, `workspace_invites.assigned_wallet_ids`, and the admin/co-admin role picker.

### Planned

- Milestone 0: Monorepo scaffolding (`apps/mobile`, `apps/web`, `packages/core`, `packages/ui`, `supabase/`) and GitHub Actions CI + Android APK workflows.
- Milestone 1: Core offline ledger, calculator keypad, multi-wallet, 50/30/20 budgeting, Safe-to-Spend, split transactions/bills, transfer auto-detection, quick reconcile, and mobile PIN + Biometric lock.
- Milestone 2: Supabase PostgreSQL migrations, RLS role enforcement (`owner`, `member`), Email + Google auth, multi-workspace switching, and invite Code/Link/QR onboarding.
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
