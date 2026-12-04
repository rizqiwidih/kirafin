# Progress & Cross-Session Context: Kirafin

This file serves as the **persistent session memory** for both human contributors and AI agents. Update it at the end of every working session before stopping so the next session resumes with zero lost context.

---

## 1. Snapshot Summary

| Field                     | Value                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------- |
| **Project Name**          | Kirafin (AI Assistant: Kira)                                                                        |
| **License**               | MIT (Open Source)                                                                                   |
| **Repository Root**       | `/storage/emulated/0/Projects/Kirafin`                                                              |
| **Current Phase**         | Visual V2 and security/sync hardening, releasing `v1.0.6`                                           |
| **Current Version**       | `1.0.6`                                                                                             |
| **Active Milestone**      | M6 web companion polish and release QA                                                              |
| **Next Immediate Action** | Apply pending Supabase migrations `20261204000007`..`20261204000019` on live DB and QA `v1.0.6` APK |
| **Latest Hardening**      | PKCE deduplication, legacy role normalization, sync diagnostics, and Hero SVG layout fix (`2026-12-04`) |
| **Last Updated**          | 2026-12-04                                                                                          |

---

## 2. Locked Product & Architectural Decisions (ADR Log)

Do not revisit these settled decisions unless the project owner explicitly requests a change:

| ID     | Decision                                                                                                                                                                                                           | Rationale / Source                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| ADR-01 | App name **Kirafin**, AI assistant **Kira**, MIT Open Source                                                                                                                                                       | Avoids Indonesian trademark conflict with existing commercial app `finku.id`.                       |
| ADR-02 | Monorepo (`pnpm` + Turborepo): `apps/mobile` (Expo RN) + `apps/web` (Next.js PWA) + `packages/core` + `packages/ui` + `supabase/`                                                                                  | Shares deterministic math, parsers, i18n, and design tokens across Android, iOS, and desktop web.   |
| ADR-03 | Offline-first with local SQLite (mobile) / Dexie (web) + Supabase PostgreSQL/Auth/Realtime sync                                                                                                                    | Instant sub-5-second logging without network dependency; free-tier managed backend.                 |
| ADR-04 | Multi-workspace (`Personal`, `Couple`, `Family`), no private wallets inside shared workspaces, no audit log                                                                                                        | Clean mental model: personal money lives in Personal workspace; shared workspaces stay transparent. |
| ADR-05 (superseded 2026-12-04 by ADR-13) | Legacy four-role matrix and per-child wallet assignment | Replaced by the flat owner/member model. |
| ADR-06 | OpenAI-compatible Custom AI Provider configured by Workspace Admin, encrypted in Supabase (`AES-256-GCM`) and proxied via `ai-proxy` Edge Function; 1 primary model with `/models` fetch + manual input            | Zero vendor lock-in; protects Admin's API key from exposure on family devices.                      |
| ADR-07 | Mandatory local fallbacks: ML Kit OCR + OS Speech-to-Text + deterministic parsers; Vision-to-OCR-text automatic fallback when primary model is text-only                                                           | App stays 100% functional offline and works with cheap/local text-only LLMs.                        |
| ADR-08 | Android Notification Listener supports major Indonesian banks/e-wallets + custom regex rules; Settings master toggle + Auto-Save vs Draft Queue mode                                                               | Balances zero-friction automation with explicit user control.                                       |
| ADR-09 | Bilingual (`id`/`en` auto-detect + override) with 5 interactive tone personas (`silly`, `professional`, `formal_brief`, `casual_friendly`, `toxic` without hate speech/SARA); balance masked (`••••••`) by default | Distinct personal feel across all copy and Kira AI without sacrificing usability or safety.         |
| ADR-10 | Auth via Email/Password + Google Sign-In; mandatory 6-digit PIN + Biometric lock on mobile; no hidden vault wallet; no automated Drive backup or account deletion flow in v1                                       | Matches exact user security scope without scope bloat.                                              |
| ADR-11 | Author code, lint, typecheck, unit tests, and web preview on Antigravity Android (`aarch64`); compile Android `.apk` automatically via GitHub Actions CI/CD                                                        | Adapts cleanly to mobile ARM64 RAM/SDK limits while keeping APK delivery automated and free.        |
| ADR-13 | Workspace roles are exactly `owner` and `member`. One active owner per workspace, enforced by a partial unique index and a trigger. Members read and write every wallet in the workspace; the owner alone manages invites, membership, workspace settings, AI config, category merge, and workspace deletion. Migration 007 maps the earliest admin to owner and everyone else to member. Account deletion transfers ownership to the earliest remaining member and keeps shared ledger history with nullable authorship. | Removes child/viewer complexity while preserving family sharing. Supersedes ADR-05. |
| ADR-12 | Milestone 5.5 pre-M6 expansion: local-only wallet card media (`1260x794` / `256x256`, never uploaded to cloud), synced card color/text/toggle metadata, `paylater` & `e_money` wallet types (`include_in_total_balance` defaults `false` for credit/paylater), `wallet_groups`, Android NFC e-money reader (`kirafin-nfc-emoney` with Scan Preview Sheet + balance-delta fallback), OS scheduled due-date reminders with masked lockscreen amounts by default + Kira tone copy, extended Net Worth assets (`etf`/`silver`/`bond`), and toggleable Home FX ticker | Captures tactile Indonesian banking/transit workflows while protecting physical card photos, lockscreen privacy, and ADR-05 `child` boundaries. |

---

## 3. Milestone Completion Matrix

| Milestone                                       | Status        | Notes                                                                                                  |
| ----------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------ |
| Documentation & Specs (24 `.md` files)          | **Completed** | All 24 specs written in English, WCAG contrast verified, cross-checked                                 |
| M0: Monorepo Foundation & CI                    | **Completed** | Workspace, packages, apps, Supabase baseline, and 3 GitHub Actions workflows verified                  |
| M1: Core Offline Ledger & Budget                | **Completed** | Pure domain engine, Drizzle SQLite, Dexie IndexedDB, Zustand stores, PIN/Biometrics, and 4 mobile tabs |
| M2: Supabase Sync & Family Roles                | **Completed** | Migrations 001 to 005, RLS isolation tests, invite-redeem Edge Function, Auth, Sync Engine, QR Invites |
| M3: Android Native Capture & Widget             | **Completed** | 13 Indonesian bank/e-wallet notification presets, Kotlin listener module, ML Kit + Tesseract OCR, Voice, Share Intent, Home Widget |
| M4: Kira Custom AI & 5 Personas                 | **Completed** | AES-256-GCM crypto, SSRF guard, `ai-models`, `ai-proxy`, AI PII redactor, 10-variant i18n, Mobile & Web AI UX |
| M5: Assets, Forecast, Analytics & Import/Export | **Completed** | `market-rates` Edge Function, portfolio/forecast/health/pockets/streak engines, SQLite/Dexie v4, CSV/XLSX/PDF |
| M5.5: Wallet Cards, Groups, Reminders & NFC E-Money | **Completed** | Migration 006 + DB v5, card customization, PayLater/groups, OS reminders, `etf`/`silver`/`bond`, NFC e-money |
| M6: Web Companion Polish & `v1.0.0`             | **In Progress** | Web sidebar shell, `/transactions`, `/budget`, and local checks pass; remote CI/deploy/APK QA pending  |

---

## 4. Session Log (Append Newest Entry at Top)

### Session 029 (2026-12-05) - Phase 7 static QA

- **Completed:** Verified SQLite migrations 11-13 have concrete SQL definitions (missing constants were caught and restored), fixed monitored-app count override order, and kept sheet/focus polish.
- **Verification:** Deno parse clean; `deno check` on the migration module passes. Full typecheck/build/device QA still pending.
- **Next:** run CI typecheck/tests/build and device QA.

### Session 028 (2026-12-05) - Sheet and focus polish

- **Completed:** Dockable sheets now cap at 76% of the window and scroll internally, preventing clipping on short screens. Settings refreshes notification permission and monitored-app counts on screen focus in addition to app foreground.
- **Verification:** Deno parse clean; no short-screen device test or Android permission flow executed.

### Session 027 (2026-12-05) - Settings permission refresh

- **Completed:** Settings now refreshes notification-access state and app/provider counts when the app returns to the foreground.
- **Verification:** Deno parse clean; no device permission flow executed.

### Session 026 (2026-12-05) - Settings notification status

- **Completed:** Settings now shows notification-access status and the number of monitored apps, linking directly to the app picker/permission screen.
- **Verification:** Deno parse clean; device permission refresh not exercised here.

### Session 025 (2026-12-05) - Phase 6 reminder toggles

- **Completed:**
  - Added preferences for debt/receivable H-1 and overdue reminders, monthly investment DCA reminders, and Monday weekly summaries.
  - Planner now emits debt, investment, and weekly items; the reminders screen exposes all three toggles and passes debts/holdings into the scheduler.
  - Weekly summaries use local calendar dates and the last 7 days of income/expense.
- **Verification:** Deno parse clean; no device notification QA on this device.
- **Next:** final QA, Android native build, and Play policy review for `QUERY_ALL_PACKAGES`.

### Session 024 (2026-12-05) - Phase 5 notification app picker

- **Completed:**
  - Added native `listInstalledApps()` (label, package, system flag) and `QUERY_ALL_PACKAGES` declaration. No app icons yet, by request.
  - Added local `notification_app_settings` (SQLite v13), app-enabled overrides for native allowed packages, and the all-installed-apps picker with search and selection badges.
  - Unknown selected apps now feed the raw-draft queue; provider rules still parse known bank/e-wallet notifications.
  - Existing permission, revoke consent, and open Android settings controls remain.
- **Verification:** Deno parse clean; Android native code not compiled on this device.
- **Next:** Phase 6 reminder toggles and final device QA.

### Session 023 (2026-12-05) - Phase 4 reports and budget

- **Completed:**
  - Reports now has the Laporan tab structure: Ringkasan, Kategori, Tren, Anggaran, Kalender, with the range control retained.
  - Added category spend, budget progress, and a month calendar view.
  - Added local monthly evaluation notes (SQLite v12) with a save action.
  - Reports now has a custom header, month navigation, net-cashflow hero, and a floating summary sheet with income, expense, health, and evaluation note.
  - Budget keeps the existing engine, but its cycle summary now sits in a floating draggable sheet above the tab bar; the Anggaran tab in Reports links to it.
- **Verification:** Deno parse clean; no typecheck/device QA on this device.
- **Next:** Phase 5 settings and notification app picker.

### Session 022 (2026-12-05) - Phase 3 transaction drafts

- **Completed:** Added local-only `notification_raw_drafts` (SQLite v11), raw fallback for selected apps without a parser, a pending-notification banner on Transactions, visible kind chips, and raw-draft review/dismiss plus manual-log actions in the notification queue.
- **Verification:** Deno parse clean; no typecheck/device QA on this device.
- **Next:** Phase 4 Reports/Budget layout.

### Session 021 (2026-12-05) - Phase 1-2 interaction foundation

- **Completed:**
  - Added `FlipCard` (tap-only Reanimated flip, reduced-motion aware) and wired it to the wallet card. The back shows wallet type, currency, card last4, recorded balance, and a tap-to-flip-back hint.
  - Home now uses a plain balance header plus the primary wallet card with a stacked-card backdrop; the four actions (Catat, Transfer, Rutin, Analitik) and the summary cards live inside the floating draggable activity sheet above the tab bar. Wallet screen adds the same stacked-card treatment. Visual V2 palette is unchanged.
- **Verification:** Deno parse on all changed TS/TSX: 0 errors; `git diff --check` clean. Typecheck/build/device QA not run on this device.
- **Next:** Phase 3 transactions/draft review, then Phase 4 report/budget layout.

### Session 020 (2026-12-05) - Re-login dedupe, workspace deletion, notification app picker

- **Completed:**
  - Fixed duplicate workspace creation on re-login by excluding only bootstrap outbox rows from `isWorkspaceEffectivelyEmpty`; real local data still blocks pruning.
  - Added owner-only workspace deletion in the mobile switcher, with confirmation and last-workspace protection; soft-delete is queued through the outbox.
  - Reworked notification capture settings into a SAVVR-style picker: search, provider tiles with check badges, monitored count, wallet mapping, revoke consent, and Android settings shortcut.
  - Base-currency totals now exclude archived/non-base wallets; transaction authorship is enforced by trigger; invite use rolls back on membership failure; draft approval runs in one SQLite transaction.
- **Verification:** Deno parse on all changed TS/TSX: 0 errors; `git diff --check` clean. Typecheck/tests/build not run on this device.
- **Next:** run CI gates and device QA; no Supabase SQL is required for this fix.

### Session 019 (2026-12-04) - Release `v1.0.6` runtime bugfixes (PKCE race, cloud role/sync errors, Hero SVG cutoff)

- **Completed:**
  - `apps/mobile/src/services/authSession.ts`: deduplicated concurrent/repeated `completeAuthFromUrl` executions per PKCE `code` / OTP key (`inflightAuthExchanges` + `completedAuthKeys`), with `client.auth.getSession()` fallback when another listener already exchanged the code; kept implicit token callbacks rejected per ADR-10 / Session 018.
  - `apps/mobile/src/services/outboxPush.ts`, `syncEngine.ts`, `apps/mobile/app/(auth)/login.tsx`: normalized legacy cloud roles (`admin` -> `owner`) so `canUseLedger` remains accurate for Home action pills and bottom `+` FAB, isolated missing v2 extension table errors (`PGRST205` / `42P01`) so core sync still runs while naming unmigrated tables, surfaced exact provisioning/sync error text in English & Indonesian `login.tsx`.
  - `apps/mobile/app/(tabs)/index.tsx`, `src/components/v2/BalanceCard.tsx`, `src/components/v2/ActionPill.tsx`: measured `onLayout` dimensions for `<Svg>` gradients + `tokens.accent` fallback background to prevent vertical/horizontal clipping on Android Fabric; localized `BalanceCard` copy.
  - Bumped `APP_VERSION` to `1.0.6` in `apps/mobile/app.config.ts`.
- **Verification:** `pnpm turbo lint`, `pnpm turbo typecheck`, and `pnpm turbo test` (12 mobile test files, 30 tests passed).
- **Next:** Push `v1.0.6` tag for Android APK release; apply `supabase/migrations/20261204000007_*.sql` through `20261204000019_*.sql` on live Supabase project (`dtdjiizlwzgkbrhspzty`).

### Session 018 (2026-12-04) - Security, sync, and data hardening

- **Completed:**
  - Migrations 017/018: owner-only `merge_categories` (null-auth reject, anon revoked), immutable `workspaces.created_by` with the deletion-transfer exception, cascade-safe last-owner trigger, workspace-scoped `transaction_splits`, and a stale-write LWW guard on every synced table.
  - Edge functions: ai-proxy/ai-models require `owner`; SSRF helper canonicalizes bracketed/mapped IPv6, blocks private/reserved ranges, and fails closed on DNS; invite redemption rejects soft-deleted workspaces.
  - Auth: mobile callback accepts only the configured `kirafin://auth/callback` with PKCE or OTP (implicit tokens rejected); lockout state hydrates before the PIN gate; reset-PIN requires a fresh sign-in and no longer wipes local synced data.
  - Login bootstrap pruning no longer creates a second workspace on re-login; the workspace switcher can delete an owned workspace with confirmation, while the last workspace is protected.
  - Notification capture settings now use a SAVVR-style app picker with search, provider tiles, monitored count, wallet mapping, revoke consent, and an Android settings shortcut.
  - AI rate limiting is scoped per member after authorization; web pull now includes `workspace_members`. Base totals exclude archived/non-base wallets; transaction authorship is enforced by trigger; invite claim rolls back on membership failure; draft approval is one SQLite transaction; partial cloud env fails fast while offline mode still boots.
  - Sync: mobile/web keyset pagination by `(updated_at, id)` with exact server timestamps and no cursor advance on failure; web pulls all phase-2 tables in dependency order; web rewrites the `local-owner` sentinel to the Supabase user at push and never sends it.
  - Web data: invites/creator membership persist via outbox; imports dedupe by hash with a wallet selector and error state; account switch wipes Dexie; health score uses per-category spend (incl. splits), goals, needs, and debt payments; `sanitizeNextPath` rejects encoded/backslash host escapes.
  - Mobile data: split-aware budget/report aggregation via core `aggregateExpenseSpend`; split-safe `isWorkspaceEffectivelyEmpty` + orphan-free prune; notification draft dedupe; idempotent card payment; transactional SQLite migrations with idempotent ALTERs; wallet-currency transactions with an explicit FX error; new wallets restricted to the workspace base currency.
  - Core: direction-aware card transfers (payment subtracts, cash advance adds, unknown ignored), day-of-month due dates, currency-aware minimum, month-end forecast schedules for bills/rules, and receipt totals no longer double-count the admin fee.
- **Verification:** Deno parse on every changed TS/TSX: 0 parse errors; `deno check` on new pure helpers (`creditCardStatement`, `forecast`, `sanitizeNextPath`, `authCallbackParser`, `ssrf`) passed. Vitest/typecheck/build were not run; no dependency install was allowed on this device.
- **Also fixed after the hardening pass:** local-date cycle/month filters and `paydayWeekendShift` on mobile and web, couple cycle spend scoped to the current cycle, dependency ordering for the remaining mobile outbox tables, corrupt-outbox-payload isolation, derived Android `versionCode`, and `pnpm-lock.yaml` regenerated for Sora + Instrument Serif.
- **Blockers:** none in code. CI still must run `pnpm install`, typecheck, unit tests, web build, and the Postgres harness.
- **Next:** run the repo test/typecheck/build gates in CI, then visual QA on 320/393 px in both themes.

### Session 017 (2026-12-04) - Visual V2 (dark violet, motion, flow delta)

- **Completed:**
  - Wrote `docs/superpowers/specs/2026-12-04-visual-v2-design.md`: palette, type, 5-point grid, radius, motion, component inventory, per-screen flow delta, rollout gates.
  - Updated `DESIGN.md` to the V2 system and recorded the visual rollout in `CHANGELOG.md`.
  - Replaced `packages/ui` tokens with the dark violet system plus light parity, Sora and Instrument Serif, new radii, motion durations/easings, layout grid constants, and rewritten contrast tests.
  - Updated mobile and web font loading, dark default, web CSS variables, and the web shell theme.
  - Added V2 primitives: BalanceCard, ActionPill, TransactionRow, ScreenHeader/SectionHeader/StatCard, SegmentedControl, charts (AreaChart, BarChart, ArcGauge, ScoreRing), FilterSheet.
  - Dashboard hero uses a violet gradient with four action pills, a People row, a 320ms entrance, and a bottom FAB that opens the quick-capture sheet; transactions use the filter sheet with type and wallet filters.
  - Reskinned budget, reports, AI chat/settings, settings hub and subpages, onboarding, profile, legal, couple hub/loans/review/wallets, statement, menu, wallets add/edit, planning, investments, import/export, notifications, workspace invite/members/join/switcher, quick-add keypad/scan/voice, and auth login/register/pin-lock.
  - Scoped the dashboard eye to the hero balance; budget, transactions, wallets, planning, reports, and scan always show their amounts, so one control no longer hides the whole app. Web controls now mask only the page summary total.
  - Reskinned the web shell plus 18 pages: dark sidebar, violet active states, 24/16/999 radii, Sora, one serif accent per page, and no table overflow.
- **Verification:** Deno parse across mobile, web, and UI: 0 errors. Static checks: no hard-coded hex in touched screens, no `tokens.` inside `StyleSheet.create`, no unused v2 imports, no em dash. Not run: typecheck, lint, tests, web build, device QA.
- **Blockers:** `pnpm-lock.yaml` still resolves `space-grotesk`; the new `sora` and `instrument-serif` dependencies need `pnpm install` before CI. No typecheck, build, or device QA yet.
- **Next:** run `pnpm install`, typecheck, lint, tests, and the web build; capture 320px and 393px screenshots in both themes; then commit and push.

### Session 016 (2026-12-04) - SAVVR Parity Rewrite

- **Completed:**
  - Reduced workspace roles to `owner`/`member` across schema, RLS, clients, invites, docs, and local DBs (migrations `008`-`009`, SQLite v6, Dexie v6). Added single-owner index and last-owner trigger, RLS harness `scripts/db-test.sh`, and CI `postgres-harness` job.
  - Added atomic account deletion: `delete_account(p_user_id)` RPC, `delete-account` Edge Function, mobile deletion flow, nullable authorship, and `supabase/tests/delete_account.sql`.
  - Adopted the SAVVR design system: tokens, Space Grotesk, radii, light default, contrast gate, screenshot script, and aligned `DESIGN.md`.
  - Added seven migrations (`010`-`016`): couple loans, credit card statements, duplicate dismissals, owner category merge RPC, e-money terminals, avatar fields, and the atomic account-deletion RPC. Added nine core engines with Vitest coverage (loans, statements, duplicates, merge guard, terminals, avatar, streak, KPR, 50/30/20) plus mobile/web persistence and screens.
  - Added public web calculators, install/privacy/terms/delete-account pages, web workspace/role updates, and new-table pull support in both sync engines.
- **Verification (static only):**
  - `deno lint` parse across apps/packages/functions -> no parse errors.
  - `bash -n scripts/db-test.sh` -> OK; migration filenames sorted; no legacy role strings in runtime code; no em dash in new copy.
  - **Not run:** `pnpm install`, `turbo typecheck/lint/test`, web build, SQL harness, any device/QA pass.
- **Open Blockers / Questions:**
  - `pnpm-lock.yaml` lacks `space-grotesk` and `playwright`; `pnpm install` required before push.
  - `typedRoutes` temporarily disabled in `apps/mobile/app.config.ts`; re-enable after Expo regenerates route types.
  - Screen render tests from the plan are absent (mobile runner has no React Native renderer installed).
  - E-money terminal mapping has engine, table, repository, and sync; `scan-emoney.tsx` exposes no terminal id yet, so the UI is not wired.
- **Exact Next Steps:**
  1. Run `pnpm install`, then `pnpm turbo typecheck lint test` and `pnpm --filter @kirafin/web build` in an ext4 workdir or CI.
  2. Push branch `feat/savvr-parity` and open a PR so `supabase-check.yml` runs both SQL jobs.
  3. Fix CI failures at the root cause, then merge only after the owner reviews.

### Session 015 (2026-12-04, `v1.0.3` Live Cloud Outbox, NFC History, System Locale, PIN & Notif Persistence, APK Cleanup, Ticker & UI Polish)

- **Completed:**
  - **Live Supabase Outbox & Workspace Bootstrap Fix (`syncEngine.ts`, `repository.ts`, `useLedgerData.ts`, `20261204000007_fix_workspace_bootstrap_rls.sql`):** Diagnosed live `POST /rest/v1/workspaces?on_conflict=id -> 403` RLS failure when using `.upsert()` before `workspace_members` exists; switched `ensureCloudWorkspaceProvisioned()` to dependency-safe `.insert()`, ordered outbox flushes by table dependency (`workspaces -> wallet_groups -> wallets -> categories -> ... -> transactions`), scrubbed residual `'offline-local-user'` values across outbox payloads, and triggered debounced `scheduleWorkspaceSync()` from `useInvalidateWorkspace()` so logged transactions push immediately to Supabase.
  - **System Locale, PIN Disable Lock & Notification Capture Persistence (`storage.ts`, `usePreferencesStore.ts`, `useCaptureStore.ts`, `useLockStore.ts`, `pinSecurity.ts`, `pin-lock.tsx`, `KirafinNotifListenerModule.kt`, `_layout.tsx`):** Evaluated OS device locale dynamically when `localeMode === 'system'` (`syncSystemLocaleIfNeeded`), added explicit `@kirafin/pin_active_v1` flag + Manage PIN toggle switch + `evaluateResumeLock` guard when PIN is removed, persisted `useCaptureStore` with `kirafin-capture-v1`, switched `KirafinNotifListenerModule.kt` to `.commit()` + `requestRebind()`, and always synced/drained bank notifications on boot and `AppState` `'active'`.
  - **NFC Chip Transaction History (`KirafinNfcEmoneyModule.kt`, `decoder.ts`, `emoney.test.ts`, `scan-emoney.tsx`):** Added APDU chip history decoding for BCA Flazz Gen 2 (SFI `0x84`/`0x85` + DESFire circular fallback), Mandiri e-money (`00D1`), and BNI TapCash (`903201`/`903203`) with timestamps, terminal IDs, and ending balances; displayed chip history in `scan-emoney.tsx` and back-calculated `openingBalanceMinor` cleanly on new-card registration.
  - **Downloaded APK Auto-Cleanup (`updateService.ts`, `_layout.tsx`):** Tracked pending APK installs in `@kirafin/pending_apk_cleanup_v1` and added `cleanupDownloadedApks()` so cached installer `.apk` files are deleted automatically on updated boot, subsequent active resume, or before downloading newer releases.
  - **Timestamps (`HH:mm`), Bilingual Category Labels & Free Live FX/Gold Ticker (`dateTime.ts`, `defaultCategories.ts`, `marketRatesClient.ts`, `investments.tsx`, `index.tsx`, `wallets.tsx`, `transactions.tsx`, `keypad.tsx`, `queue.tsx`, `settings/index.tsx`):** Added `formatDateTimeLabel`/`formatTimeLabel`/`formatDateHeaderLabel` and `translateCategoryLabel` across Home, Wallets, Transactions, Notification Queue, Quick-Add timestamp chips, and NFC History; built zero-key free FX (`open.er-api.com`) and Gold (`coingecko.com` `pax-gold` / `31.1034768`) ticker cached locally for 30m and displayed in one slim top bar on Home.
  - **Collapsible White Sheet & `Menu` / `Budget` / `Reports` Neobank Redesign (`DockableWhiteSheet.tsx`, `menu.tsx`, `budget.tsx`, `reports/index.tsx`):** Added swipeable/tappable `DockableWhiteSheet` (`collapsed` <-> `peek`) on Home & Wallets, fixed 2-column bento grouping in `Menu`, added Cycle Hero card + 100% localized `Kebutuhan/Keinginan/Tabungan` bars in `Budget`, and built SVG Health Score Gauge + Cashflow/Leaks/Streak cards in `Reports`.
- **Next Immediate Action:**
  - Commit, tag `v1.0.3`, push `origin main v1.0.3`, and apply `20261204000007_fix_workspace_bootstrap_rls.sql` on Supabase Dashboard/MCP.

### Session 014 (2026-12-04, `v1.0.2`: Flazz Gen 2 NFC, Native PIN PBKDF2, Auto-Notification Wallets, Cloud Restore, AI Provisioning & Floating Dock Redesign)

- **Completed:**
  - **Indonesian NFC E-Money Readers (`KirafinNfcEmoneyModule.kt`, `packages/core/src/parsers/emoney/decoder.ts`, `dictionary.ts`, `scan-emoney.tsx`, `emoney.test.ts`):**
    - Replaced placeholder Flazz AID with verified **BCA Flazz Gen 2** AIDs (`A0000000180F0000018001` + `00A40100020200` + `00B081008E` Track 2 PAN + `803200030400000000` / `805C000204` balance) plus verified **TapCash** (`112233445566`, `A000424E49100001`), **Mandiri**, **BRIZZI** (`905A00000316000000`), and **JakCard/MegaCash** AIDs/APDUs.
    - Added explicit legacy **BCA Flazz Gen 1** (`A00000000386980701`) encrypted chip detection (`ERR_FLAZZ_GEN1_ENCRYPTED`), surfacing an inline manual Flazz balance entry/save flow right inside `scan-emoney.tsx`.
  - **Instant Native PIN Crypto (`apps/mobile/modules/kirafin-crypto/`, `pinCrypto.ts`, `pinSecurity.ts`, `pin-lock.tsx`):**
    - Added native Android Kotlin module `KirafinCrypto` using `SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")` (`100_000` iterations in `<15ms`) accessed via `globalThis.expo.modules.KirafinCrypto` so Node/Vitest cleanly falls back to `pbkdf2Async` without importing React Native Flow files. Guarded Back navigation during PIN save and localized biometric cancel prompt.
  - **ShopeePay -> SeaBank Notification Capture & Friendly UX (`builtinRules.ts`, `repository.ts`, `notificationCapture.ts`, `notifications/rules.tsx`, `notifications/queue.tsx`, `notifications.test.ts`):**
    - Added package aliases (`com.shopee.id.pay`, `com.shopee.id.wallet`, `id.co.seabank.android`), expanded ShopeePay/SeaBank transfer keywords, merged builtin `packageAliases` & keyword updates inside `listNotificationRules()`, and synced notification allowed-packages on cold boot in `_layout.tsx`.
    - Added automatic provider-wallet matching and missing-wallet auto-creation via `INDONESIAN_WALLET_PRESETS` plus automatic 15-minute `matchInternalTransfers` + `mergeTransferPairWithOutbox` inside `processNotificationEvents()`.
    - Rebuilt `notifications/rules.tsx` into grouped per-provider Indonesian toggles with a collapsible `"Mode Lanjutan"` accordion hiding developer regex/simulator tools.
  - **Cloud Data Sync, Clear-Data Restore & Kira AI Provisioning (`repository.ts`, `syncEngine.ts`, `_layout.tsx`, `(auth)/login.tsx`, `(auth)/register.tsx`, `auth/callback.tsx`, `onboarding/index.tsx`, `onboarding/setup.tsx`, `settings/index.tsx`, `ai/settings.tsx`, `ai/chat.tsx`):**
    - Fixed root cause of empty Supabase sync & missing data after Clear All App Data + re-login: added `rebindOfflineUserToAuthenticatedUser()`, `user_profiles` cloud upsert/restore, `ensureCloudWorkspaceProvisioned()` (upserts `workspaces` + `workspace_members` admin row), expanded `SYNC_TABLES` to all 14 domain tables (translating `bills_subscriptions` `remind_days_before` <-> `remindDaysBeforeJson`), added `syncAllWorkspacesOnAuthChange()` to discover cloud workspaces, prune unused empty local placeholder bootstrap workspaces, pull cloud data on login/OTP/callback/app boot, and added live Cloud Sync Status + `"Sinkronkan Sekarang"` button in `(auth)/login.tsx` plus `"Sudah punya akun cloud? Masuk & pulihkan data"` shortcut on `onboarding/index.tsx`.
    - Wired `ensureCloudWorkspaceProvisioned()` + `useSafeAreaInsets` + bilingual copy into `ai/settings.tsx` and `ai/chat.tsx` so Kira AI Settings no longer fails with `403 Only workspace admins can query AI models` or clips behind the gesture bar.
  - **Neobank Home, Wallets, Floating Capsule Nav & Bilingual Copy (`dictionary.ts`, `_layout.tsx`, `menu.tsx`, `index.tsx`, `wallets.tsx`, `budget.tsx`, `transactions.tsx`, `WalletCardPreview.tsx`, `quick-add/keypad.tsx`, `workspace/join.tsx`, `planning/investments.tsx`):**
    - Replaced bottom tab bar with floating dark capsule 5-slot dock (`Beranda`, `Dompet`, Acid Lime `+`, `Anggaran`, `Menu`) and deleted the unexplained `pendingOutboxCount` badge (`16`/`15`).
    - Redesigned `index.tsx` with avatar + workspace + streak + bell + eye header, Hero `Saldo tercatat` with `+ Catat` / `⇄ Transfer` + **right-edge colored Wallet Peek Tab**, swipeable 4-card carousel + indicator dots, and docked white `Transaksi` preview sheet.
    - Redesigned `wallets.tsx` with collapsible total & e-money bars, selectable colored wallet cards with `↗` edit button, monthly inflow/outflow summary cards, and docked white `Aktivitas` sheet with 4 circular quick buttons (`Catat`, `Transfer`, `Rutin`, `Analitik`).
    - Bumped `apps/mobile/app.config.ts` version to `1.0.2` and synced docs (`docs/PROGRESS.md`, `docs/LESSONS.md`, `CHANGELOG.md`).
- **Verification Observed:**
  - `pnpm --filter @kirafin/{core,ui,mobile,web} typecheck` -> PASS (`4/4` packages, 0 errors).
  - `pnpm --filter @kirafin/{core,ui,mobile,web} lint` -> PASS (`4/4` packages, `209` files checked via Biome: core `55`, ui `12`, mobile `99`, web `43`, 0 errors).
  - `pnpm --filter @kirafin/{core,ui,mobile,web} test` -> PASS (`@kirafin/core`: 16 files / 79 tests; `@kirafin/ui`: 1 file / 3 tests; `@kirafin/mobile`: 8 files / 20 tests; `@kirafin/web`: 4 files / 11 tests; 29 files / 113 tests total).
  - `pnpm --filter @kirafin/web build` (`next build --webpack`) -> PASS (`18/18` routes built).
- **Next Immediate Action:**
  - Tag & push `v1.0.2` to GitHub Releases and ensure `AI_KEY_ENCRYPTION_SECRET` is configured on Supabase Edge Functions.

### Session 013 (2026-12-03, Onboarding PIN Unlock, Auth Deep Links, BottomSheet Modal & Android Typography Fix)

- **Completed:**
  - Fixed PIN setup & unlock responsiveness (`apps/mobile/src/services/pinCrypto.ts`, `pinSecurity.ts`, `apps/mobile/app/(auth)/pin-lock.tsx`, `apps/mobile/app/_layout.tsx`, `onboardingGate.ts`): switched PBKDF2 hashing/verification to non-blocking `pbkdf2Async` (`100_000` iterations, `asyncTick: 10`), added explicit loading indicator, fixed setup mismatch `(0)` suffix, prevented background auto-lock from triggering while `!hasCompletedOnboarding`, ensured PIN lock takes priority if `isLocked` on cold boot, added Back navigation + `mode=manage` view (Change PIN, Remove PIN, Biometrics toggle), and added `auth` deep-link segment exemption.
  - Fixed Supabase Email confirmation `localhost:3000` redirect & Google OAuth error handling (`apps/mobile/src/services/authCallbackParser.ts`, `authSession.ts`, `app/auth/callback.tsx`, `app/(auth)/login.tsx`, `app/(auth)/register.tsx`, `app/_layout.tsx`, `apps/web/src/app/auth/callback/route.ts`): passed `emailRedirectTo` (`kirafin://auth/callback`) on mobile `signUpWithEmailPassword`, added `Linking` deep-link listener + `/auth/callback` route handling PKCE `code`, `token_hash`, and `#access_token=` fragments, added inline 6-digit OTP verification + resend button in `register.tsx`, and pre-checked `/auth/v1/settings` in `signInWithGoogleOAuth` so disabled Google providers surface actionable guidance instead of raw Chrome JSON errors.
  - Replaced `BottomSheetModal` portal in `apps/mobile/src/components/WhiteBottomSheet.tsx` with a native `<Modal transparent statusBarTranslucent>` + `GestureHandlerRootView` + inline `@gorhom/bottom-sheet` `<BottomSheet>` (`enableDynamicSizing={false}`) so `ReminderOptInModal` on `onboarding/security.tsx` (`Lanjut`) and all `transparentModal` sheets render reliably on Android.
  - Fixed clipped `"Lewati"` text on `onboarding/index.tsx` and stripped conflicting `fontWeight` declarations from Android `PlusJakartaSans_*` custom font styles across mobile components and tabs, localized `pin-lock`, `login`, `register`, and `workspace/switcher`, and bumped `apps/mobile/app.config.ts` version to `1.0.1`.
  - Synced documentation (`docs/ENV.md`, `docs/LESSONS.md`, `docs/PROGRESS.md`, `CHANGELOG.md`).
- **Verification Observed:**
  - `pnpm --filter @kirafin/{core,ui,mobile,web} typecheck` -> PASS (`4/4` packages, 0 errors).
  - `pnpm --filter @kirafin/{core,ui,mobile,web} lint` -> PASS (`4/4` packages, `206` files checked via Biome, 0 errors).
  - `pnpm --filter @kirafin/{core,ui,mobile,web} test` -> PASS (`@kirafin/core`: 16 files / 77 tests; `@kirafin/ui`: 1 file / 3 tests; `@kirafin/mobile`: 8 files / 20 tests incl. `authCallback.test.ts` + expanded `onboardingGate.test.ts` & `securityAndStores.test.ts`; `@kirafin/web`: 4 files / 11 tests; 29 files / 111 tests total).
- **Next Immediate Action:**
  - Commit and tag `v1.0.1` to publish Release `v1.0.1`, and configure Supabase Dashboard `Authentication -> URL Configuration` (`kirafin://**`) plus `Providers -> Google`.

### Session 012 (2026-12-03, Modern Fintech Minimalism Redesign, First-Install Onboarding, NFC Fix & In-App Auto-Update)

- **Completed:**
  - Updated `@kirafin/ui` (`packages/ui/src/tokens/colors.ts`, `radii.ts`, `themes/dark.ts`, `themes/light.ts`, `tests/tokens.test.ts`), `DESIGN.md`, and `apps/web/src/app/globals.css` to Modern Fintech Minimalism: Dark Charcoal (`#0E110E`) default canvas, Acid Lime (`#C8F71F`) CTAs with `#111111` foreground, Olive (`#7A9A1E`) initials avatar, white interactive Bottom Sheet tokens (`#FFFFFF` / `#F4F4F5` / `#D4D4D8`), and WCAG AA Light Mode parity (`#3F6212` `accentText`).
  - Added `@kirafin/core` `splitNestedCurrencyParts` (`src/math/nestedCurrency.ts`), `parseSemver`/`compareSemver`/`isUpdateAvailable` (`src/sync/semver.ts`), and `UI_COPY_DICTIONARY` (`src/i18n/dictionary.ts`) with automated Vitest tests (`nestedCurrency.test.ts`, `semver.test.ts`, `i18n.test.ts`).
  - Fixed Indonesian NFC e-money `"Unrecognized"` failures in `apps/mobile/modules/kirafin-nfc-emoney/android/src/main/java/app/kirafin/nfcemoney/KirafinNfcEmoneyModule.kt`, `src/index.ts`, and `packages/core/src/parsers/emoney/decoder.ts` (`EXTRA_READER_PRESENCE_CHECK_DELAY = 5000`, stabilization retries, ISO 7816 `61xx` `GET RESPONSE` chaining, multi-AID & FeliCa probes for Mandiri e-money, BCA Flazz Gen 1/2, BNI TapCash CEPAS, BRI BRIZZI DESFire, JakCard, MegaCash, KMT Commuter, plus structured `EmoneyNfcErrorCode` diagnostics).
  - Built First-Install Onboarding (`apps/mobile/app/onboarding/index.tsx`, `setup.tsx`, `security.tsx`, `src/services/onboardingGate.ts`) with `@react-native-async-storage/async-storage` persistence, zero-flicker Splash/Route Guard in `app/_layout.tsx`, and contextual notification permission Bottom Sheet (`ReminderOptInModal.tsx`).
  - Redesigned mobile navigation & screens around `@gorhom/bottom-sheet` (`WhiteBottomSheet.tsx`), `Plus Jakarta Sans` (`expo-font`), `NestedCurrencyText.tsx`, `lucide-react-native`, `react-native-svg` (`KirafinIllustrations.tsx`), `expo-haptics`, `expo-image-manipulator`, concise 4-block Home (`(tabs)/index.tsx`), `#7A9A1E` avatar + `+ Tambah` pill header (`(tabs)/_layout.tsx`), and dedicated Settings Hub (`app/settings/index.tsx`).
  - Implemented Android GitHub Releases in-app auto-update (`apps/mobile/src/services/updateChecker.ts`, `updateService.ts`, `UpdateAvailableSheet.tsx`, `REQUEST_INSTALL_PACKAGES` + `version: '1.0.0'` in `app.config.ts`, `EXPO_PUBLIC_GITHUB_OWNER`/`REPO` in `.env.example`, `env.ts`, and `.github/workflows/android-apk.yml`).
  - Synced documentation (`DESIGN.md`, `docs/DESIGN-SYSTEM.md`, `docs/UI-SPEC.md`, `docs/USER-FLOW.md`, `docs/ENV.md`, `docs/LESSONS.md`, `docs/TASKS.md`, `docs/PROGRESS.md`, `CHANGELOG.md`).
- **Verification Observed:**
  - `pnpm turbo typecheck --force` -> PASS (`4/4` packages, 0 errors).
  - `pnpm turbo lint --force` -> PASS (`4/4` packages, `203` files checked via Biome, 0 errors, 0 warnings).
  - `pnpm turbo test --force` -> PASS (`@kirafin/core`: 16 files / 77 tests; `@kirafin/ui`: 1 file / 3 tests; `@kirafin/mobile`: 7 files / 17 tests; `@kirafin/web`: 4 files / 11 tests; 28 files / 108 tests total).
  - `pnpm --filter @kirafin/web build` (`next build --webpack`) -> PASS (`18/18` routes built).
  - Note: Kotlin native compilation (`KirafinNfcEmoneyModule.kt`) and physical Android APK sideload / device NFC tap walkthrough remain delegated to `.github/workflows/android-apk.yml` and physical device QA per `AGENTS.md` / `KI-01`.
- **Next Immediate Action:**
  - Push branch/commits to trigger `.github/workflows/android-apk.yml` and run physical Android device QA (onboarding, bottom sheets, NFC tap across Indonesian e-money cards, and auto-update prompt).

### Session 011 (2026-12-03, External Infrastructure, CI/CD & Android APK Verification)

- **Completed:**
  - Provisioned Supabase project `kirafin` (`dtdjiizlwzgkbrhspzty`, region `ap-southeast-1`), applied migrations `000` through `006`, executed `supabase/tests/rls.sql` cleanly (`BEGIN ... ROLLBACK` with 0 errors), and deployed all 4 Edge Functions (`invite-redeem`, `market-rates`, `ai-models`, `ai-proxy` v2 with `supabase/functions/deno.json` import map).
  - Created public GitHub repository `rizqiwidih/kirafin`, pushed `main` (`18ea918`), and configured GitHub Actions secrets (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_WEB_BASE_URL`) and variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`).
  - Resolved CI and native Android build blockers found in live GitHub Actions runs: added Deno import map for `@supabase/supabase-js` (`supabase-check.yml`), upgraded `zod` (`^4.6.6`) plus `tinypool` (`>=2.1.2`) and `decode-uri-component` (`>=0.5.1`) overrides (`pnpm audit --audit-level=high`), removed `secrets.*` from step-level `if:` in `.github/workflows/android-apk.yml`, pinned `react-native-screens` (`~4.23.0`) and `react-native-safe-area-context` (`~5.6.2`) to match Expo SDK 55, and switched `apps/mobile/modules/kirafin-*/android/build.gradle` to `expo-module-gradle-plugin`.
  - Created Vercel project `kirafin` (`prj_GJ3VS12lagSYVTBj9DUX3JKKy279`) under team `team_9OGcZIEtkJXmuJN3ERZ1CDxX` with `rootDirectory: "apps/web"` and `NEXT_PUBLIC_*` environment variables, and deployed live production `dpl_D1KFycxxzBY2PTFmCWdSV2bVPA7R` (`https://kirafin.vercel.app`, `READY`).
  - Published initial rolling GitHub Pre-release `latest-debug` (`kirafin-latest-debug.apk` + `.sha256` from run `47098936245`) and updated `.github/workflows/android-apk.yml` to automatically publish/update `latest-debug` on every `main` build while preserving `v*.*.*` for formal Releases.
- **Verification Observed:**
  - `supabase_mcp` `execute_sql` (`supabase/tests/rls.sql` on `dtdjiizlwzgkbrhspzty`) -> PASS (`[]`, all role assertions succeeded inside `ROLLBACK`).
  - GitHub Actions `Supabase Check` (`47097187177`) -> `success`.
  - GitHub Actions `CI` (`47101226894`, incl. `pnpm audit --audit-level=high` & `next build`) -> `success`.
  - GitHub Actions `Android APK Build` (`47098936245`, `gradlew assembleDebug` + `kirafin-android-apk` artifact) -> `success` (`11m4s`).
  - Vercel production deployment `dpl_D1KFycxxzBY2PTFmCWdSV2bVPA7R` (`https://kirafin.vercel.app`) -> `READY`.
  - Local `pnpm audit --audit-level=high` -> PASS (`0` high/critical).
- **Next Immediate Action:**
  - Install `kirafin-latest-debug.apk` from `latest-debug` release for physical Android device QA, optionally disable Vercel Deployment Protection on `kirafin.vercel.app` for public `/join` links, configure release keystore secrets when ready, and tag `v1.0.0`.

### Session 010 (2026-12-03)

- **Completed:**
  - Built responsive Next.js PWA navigation shell (`apps/web/src/components/WebAppShell.tsx` wired in `apps/web/src/app/layout.tsx`): `240px`/`72px` collapsible desktop sidebar (`aria-expanded`), `<640px` mobile quick-nav bottom bar, focus-trapped slide-over drawer with `Escape` handling, skip-to-main-content link, and persisted Light/Dark theme switcher.
  - Added `--danger` and `--positive` WCAG CSS variables to `apps/web/src/app/globals.css`, refined `apps/web/src/app/page.tsx` layout inside the shell, and built `/transactions` (`apps/web/src/app/transactions/page.tsx`) + `/budget` (`apps/web/src/app/budget/page.tsx`) alongside `listCategories`, `listBudgets`, `listAutoCategoryRules`, and `softDeleteTransactionWithOutbox` in `apps/web/src/db/repository.ts`.
  - Expanded `apps/web/tests/db.test.ts` to verify Dexie v5 `walletGroups`, `paylater` default total exclusion, `walletLocalMedia`, transaction soft-deletion balance recomputation, and sign-out wipe cleanup.
  - Updated `README.md`, `CHANGELOG.md`, `docs/TASKS.md`, and `docs/PROGRESS.md`, explicitly separating locally verified checks from remote/physical tasks (Postgres `rls.sql`, GitHub Actions `android-apk.yml` sideload QA, Vercel/Cloudflare Pages deploy, and `v1.0.0` release tag).
- **Tests Run:**
  - `pnpm turbo lint --force` -> PASS (`4/4` packages, `183` files checked via Biome, 0 errors, 0 warnings)
  - `pnpm turbo typecheck --force` -> PASS (`4/4` packages, 0 errors)
  - `pnpm turbo test --force` -> PASS (`@kirafin/core`: 14 files / 70 tests; `@kirafin/ui`: 1 file / 3 tests; `@kirafin/mobile`: 5 files / 9 tests; `@kirafin/web`: 4 files / 11 tests; 24 files / 93 tests total)
  - `pnpm --filter @kirafin/web build` (`next build --webpack`) -> PASS (18 routes built including `/budget`, `/transactions`, `/wallets`)

### Session 009 (2026-12-03)

- **Completed:**
  - Implemented Milestone 5.5.1: `supabase/migrations/20261203000006_006_wallets_cards_emoney_assets.sql`, extended `supabase/tests/rls.sql`, updated `@kirafin/core` (`types/domain.ts`, `schemas/entities.ts`, `portfolio/holdings.ts`, `wallets/appearanceAndPresets.ts`, `tests/walletsAppearance.test.ts`), and upgraded SQLite (`MIGRATION_005_SQL`) and Dexie (`version(5)`) including local-only `wallet_local_media` plus `wallet_groups` sync support.
  - Implemented Milestone 5.5.2: `WalletCardPreview.tsx`, 2-step Preset Add-Wallet wizard (`apps/mobile/app/wallets/add.tsx`), Edit Wallet `General`/`Appearance` (`apps/mobile/app/wallets/edit.tsx` with `1.586:1` card photo crop & local-only media storage), `apps/mobile/app/(tabs)/wallets.tsx` (`Wallet Groups`, collapsible `E-Money Cards`, `Recorded Balance Breakdown`), Home FX Ticker strip, and Web `/wallets` parity (`apps/web/src/app/wallets/page.tsx`).
  - Implemented Milestone 5.5.3: bilingual 10-variant OS reminder copy in `packages/core/src/i18n/dictionary.ts`, `reminderPlanner.ts` + `reminderScheduler.ts` + `tests/reminderScheduler.test.ts`, `ReminderOptInModal.tsx`, `apps/mobile/app/settings/reminders.tsx`, and extended `market-rates/index.ts` (`SILVER:XAG_IDR_GRAM`, ticker pairs) + `etf`/`silver`/`bond` UI support.
  - Implemented Milestone 5.5.4: pure TS APDU/FeliCa decoders (`packages/core/src/parsers/emoney/decoder.ts` + `tests/emoney.test.ts`), Android Kotlin module `apps/mobile/modules/kirafin-nfc-emoney/` + `android.permission.NFC` in `app.config.ts`, and `apps/mobile/app/wallets/scan-emoney.tsx` with Scan Result Preview Sheet and `child` role guard.
- **Tests Run:**
  - `pnpm turbo lint --force` -> PASS (`4/4` packages, `180` files checked via Biome, 0 errors, 0 warnings)
  - `pnpm turbo typecheck --force` -> PASS (`4/4` packages, 0 errors)
  - `pnpm turbo test --force` -> PASS (`@kirafin/core`: 14 files / 70 tests; `@kirafin/ui`: 1 file / 3 tests; `@kirafin/web`: 4 files / 10 tests; `@kirafin/mobile`: 5 files / 9 tests; 24 files / 92 tests total)
  - `pnpm --filter @kirafin/web build` (`next build --webpack`) -> PASS (16 routes built including `/wallets`)

### Session 008 (2026-12-03, Docs-Only Spec Alignment)

- **Completed:**
  - Conducted structured design interview (`/grill-me`) auditing 5 product reference screenshots against the Milestone 5 codebase and locked **ADR-12** for **Milestone 5.5** (scheduled before Milestone 6).
  - Updated specifications (documentation only; zero source code changes) across `docs/PRD.md`, `docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `docs/FOLDER-STRUCTURE.md`, `docs/UI-SPEC.md`, `docs/STATE-MANAGEMENT.md`, `docs/COPYWRITING.md`, `docs/USER-FLOW.md`, `docs/TEST-PLAN.md`, `docs/ROADMAP.md`, `docs/TASKS.md`, and `docs/PROGRESS.md`.
  - Specified: Edit Wallet (`General`/`Appearance` with local-only `1.586:1` card image crop & `256x256` logo, synced colors/toggles, WCAG `Auto`/`Light`/`Dark` text), 2-step Indonesian bank/e-wallet preset Add-Wallet wizard with auto-notification indicator, `paylater` & `e_money` wallet types, `wallet_groups`, `include_in_total_balance` Recorded Balance Breakdown, toggleable Home FX ticker, guided OS Scheduled Reminder opt-in & per-type settings (H-1 bills, 80% budget, H-3 credit/PayLater, lockscreen amounts hidden by default, active Kira persona), extended asset classes (`etf`, `silver`, `bond`), and Android Kotlin NFC e-money scanner (`kirafin-nfc-emoney` + pure TypeScript APDU/FeliCa decoders + Scan Result Preview Sheet).
- **Next Immediate Action:**
  - Wait for owner confirmation to start implementing **Milestone 5.5.1** (`supabase/migrations/006_wallets_cards_emoney_assets.sql`, `@kirafin/core` schemas/tests, local DB v5).

### Session 007 (2026-12-03)

- **Completed:**
  - Implemented Milestone 5.1 in `supabase/functions/market-rates/index.ts` (FX rates cached 6h via `open.er-api.com`, crypto & gold spot rates cached 30m via CoinGecko in Postgres `market_rates`, plus `stale: true` fallback) and added `market-rates/index.ts` to `.github/workflows/supabase-check.yml`.
  - Built `@kirafin/core` Milestone 5 engines: `portfolio/holdings.ts` (`Live API` vs `Manual Override` unit pricing, unrealized P&L minor & bps), `analytics/forecast.ts` (daily payday curve, scheduled bills, trailing spend rate, deficit date alert), `analytics/healthAndLeaks.ts` (4-pillar `0-100` Financial Health Score, Latte Factor + fee leak aggregator, `>= 1.5x` 3-month category anomaly detector, H-3/H-1 bill reminders & price-hike alerts), `planning/goalsAndPockets.ts` (`3x/6x/12x` dynamic emergency fund, Zakat `2.5%`/Charity/Tax income pockets, streak & net-worth tiers with global disable toggle), and `parsers/statements/` (`fflate`-powered CSV, `.xlsx`, Indonesian bank PDF parsers for BCA/Mandiri/BRI/BNI with duplicate hashes, and CSV/XLSX/printable PDF/JSON exporters).
  - Upgraded mobile SQLite (`apps/mobile/src/db/schema.ts`, `migrations.ts` v4) and web Dexie (`apps/web/src/db/schema.ts` v4, `repository.ts`) for `investment_holdings`, `goals`, `bills_subscriptions`, `allocation_pockets`, `market_rates`, and `gamification_stats` with outbox writes and sign-out wipe coverage.
  - Built Mobile (`apps/mobile/app/planning/investments.tsx`, `planning/index.tsx`, `reports/index.tsx`, `import-export/index.tsx`) and Web (`apps/web/src/app/investments/page.tsx`, `planning/page.tsx`, `reports/page.tsx`, `import-export/page.tsx`) screens with `••••••` default balance masking and Loading/Empty/Error states.
- **Tests Run:**
  - `pnpm turbo lint --force` -> PASS (`4/4` packages, `164` files checked, 0 errors, 0 warnings)
  - `pnpm turbo typecheck --force` -> PASS (`4/4` packages, 0 errors)
  - `pnpm turbo test --force` -> PASS (`@kirafin/core`: 12 files / 63 tests; `@kirafin/ui`: 1 file / 3 tests; `@kirafin/mobile`: 4 files / 7 tests; `@kirafin/web`: 4 files / 10 tests; 21 files / 83 tests total)
  - `pnpm --filter @kirafin/web build` (`next build --webpack`) -> PASS (15 routes built)

### Session 006 (2026-12-03)

- **Completed:**
  - Implemented Milestone 4.1 in `supabase/functions/`: `_shared/crypto.ts` (AES-256-GCM round-trip encryption/decryption with per-write random 96-bit IV), `_shared/ssrf.ts` (HTTPS enforcement, private/reserved IPv4 & IPv6 blocklist, metadata guard, DNS check), `ai-models/index.ts` (admin-only `/models` discovery with 404/405 manual fallback), and `ai-proxy/index.ts` (`/config` POST/DELETE, JWT + membership check, `child` wallet context isolation, 30 req/min rate limit, AI Privacy Mode enforcement, automatic Vision-to-OCR fallback, single JSON repair retry), wired into `.github/workflows/supabase-check.yml`.
  - Added automated Vitest coverage (`apps/web/tests/aiSecurity.test.ts`) verifying AES-256-GCM IV uniqueness & decryption plus SSRF IP/protocol rejection.
  - Implemented Milestone 4.2 in `packages/core/src/ai/` and `packages/core/src/i18n/dictionary.ts`: Zod structured output validators, markdown fence stripper, `kirafin_draft` parser, PII redactor (`redactPiiText`, `redactContextSnapshot`, `sanitizeReceiptPayloadForAi`), OpenAI provider presets, bilingual (`id`/`en`) directives, and full 10-variant dynamic copy matrix with 100% key parity, zero em-dash, zero buzzword, and anti-SARA tests (`packages/core/tests/ai.test.ts`, `i18n.test.ts`).
  - Built Admin AI Provider Settings, Kira AI Chat (with inline confirmable `kirafin_draft` transaction card and unconfigured Empty State), and Language & Tone Persona Preview screens on both Mobile (`apps/mobile/app/ai/`, `settings/language-tone.tsx`, `src/services/aiClient.ts`) and Web (`apps/web/src/app/ai/`, `settings/ai/`, `settings/language-tone/`, `src/lib/aiClient.ts`).
- **Tests Run:**
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo lint --force` -> PASS (4/4 packages, 0 errors, 0 warnings)
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo typecheck --force` -> PASS (4/4 packages, 0 errors)
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo test --force` -> PASS (Vitest passed across `@kirafin/core`, `@kirafin/ui`, `@kirafin/web`, `@kirafin/mobile`)
  - `pnpm --filter @kirafin/web build` (`next build --webpack`) -> PASS (11/11 routes)
- **Open Blockers / Questions:**
  - None. Ready for Milestone 5 on confirmation.
- **Exact Next Steps:**
  1. Start Milestone 5.1 in `docs/TASKS.md`: implement `supabase/functions/market-rates/index.ts` and Investments & Multi-Currency portfolio views.

### Session 005 (2026-12-03)

- **Completed:**
  - Implemented Milestone 3.1 pure notification parser (`packages/core/src/parsers/notifications/builtinRules.ts`, `engine.ts`, `types.ts`) covering all 13 Indonesian banks and e-wallets (BCA, Mandiri, BRI, BNI, BSI, Jago, SeaBank, Blu, GoPay, OVO, DANA, ShopeePay, LinkAja), promo/OTP ignores, custom ReDoS-safe user regex priority, and minute-bucketed `dedupeHash` generation with 16 fixture unit tests (`packages/core/tests/notifications.test.ts`).
  - Built custom Expo native Kotlin module `apps/mobile/modules/kirafin-notif-listener/` (`KirafinNotificationListenerService.kt`, `KirafinNotifListenerModule.kt`, `AndroidManifest.xml`, `src/index.ts`), upgraded local SQLite & Dexie schemas to v3 (`notification_rules`, `notification_drafts`), and shipped `apps/mobile/app/notifications/rules.tsx`, `queue.tsx`, plus Home Pending Drafts card & 1-tap Undo banner.
  - Implemented Milestone 3.2 deterministic receipt/transfer-proof parser (`packages/core/src/parsers/receipt.ts`) and bilingual slang voice parser (`packages/core/src/parsers/voice.ts`) with Vitest coverage (`packages/core/tests/receiptVoice.test.ts`).
  - Integrated Mobile on-device ML Kit OCR (`useLocalOcr.ts`, `quick-add/scan.tsx`), OS Speech-to-Text (`useVoiceCapture.ts`, `quick-add/voice.tsx`), Android Share Intent routing (`app.config.ts` + `_layout.tsx` `ShareIntentProvider`), Web Tesseract.js OCR + Web Speech API (`apps/web/src/hooks/useTesseractOcr.ts`, `useWebSpeech.ts`, `src/app/quick-add/page.tsx`), and Android Home Screen Widget (`KirafinSafeToSpendWidget.tsx`, `widgetTaskHandler.ts`, `widgetFormat.ts`, `tests/widgetAndCapture.test.ts`).
- **Tests Run:**
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo lint --force` -> PASS (4/4 packages, 0 errors, 0 warnings)
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo typecheck --force` -> PASS (4/4 packages, 0 errors)
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo test --force` -> PASS (Vitest passed across `@kirafin/core`, `@kirafin/ui`, `@kirafin/web`, `@kirafin/mobile`)
  - `pnpm --filter @kirafin/web build` (`next build --webpack`) -> PASS
  - Kotlin native compilation (`KirafinNotificationListenerService`) and Android APK prebuild/widget rendering are delegated to `.github/workflows/android-apk.yml` (Android local device does not run Gradle builds per `AGENTS.md`).
- **Open Blockers / Questions:**
  - None. Ready for Milestone 4 on confirmation.
- **Exact Next Steps:**
  1. Start Milestone 4.1 in `docs/TASKS.md`: implement `supabase/functions/_shared/crypto.ts` (AES-256-GCM), `ssrf.ts`, `ai-models`, and `ai-proxy`.

### Session 004 (2026-12-03)

- **Completed:**
  - Implemented Milestone 2.1 in `supabase/`: migrations `20261203000001_001_core_workspaces.sql` through `20261203000005_005_rls_policies.sql` (helpers `get_workspace_role`, `can_access_wallet`, `workspace_ai_config_public` security-invoker view) and transactional RLS test matrix `supabase/tests/rls.sql`.
  - Implemented Milestone 2.2 shared sync utilities in `packages/core/src/sync/lww.ts` (`shouldAcceptIncomingRecord`, PostgREST case mapping, `generateInviteCode`) with unit tests in `packages/core/tests/sync.test.ts`, plus `supabase/functions/invite-redeem/index.ts` and `_shared/supabaseAdmin.ts` wired into `.github/workflows/supabase-check.yml`.
  - Upgraded local persistence schemas and repositories (`apps/mobile/src/db/`, `apps/web/src/db/`) to schema v2 for workspace members, child wallet assignments, and local invite records.
  - Implemented Mobile & Web Supabase Auth (`login`, `register`, Web SSR `proxy.ts` + `/auth/callback`, `signOutAndWipeLocalData` / `signOutAndWipeWebData`), Outbox Push + LWW Delta Pull + Realtime sync engines (`apps/mobile/src/services/outboxPush.ts`, `syncEngine.ts`, `apps/web/src/lib/syncEngine.ts`), and Workspace Switcher, Members & Child Wallet Checklist, QR Code Invite Generator/Scanner, and `/join/[code]` screens across both apps.
- **Tests Run:**
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo lint --force` -> PASS (4/4 packages, 0 errors, 0 warnings)
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo typecheck --force` -> PASS (4/4 packages, 0 errors)
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo test --force` -> PASS (4/4 packages, 48 tests passed across 13 test files: `@kirafin/core` 31, `@kirafin/ui` 3, `@kirafin/web` 8, `@kirafin/mobile` 6)
  - `pnpm --filter @kirafin/web build` (`next build --webpack`) -> PASS (routes `/`, `/auth/callback`, `/join/[code]`, `/login`, `/register`, `/workspaces`, Proxy middleware)
  - Static RLS SQL & Deno Edge Function files authored; live Postgres RLS test (`psql`) and Deno bundle check (`deno`) remain delegated to `.github/workflows/supabase-check.yml` because `psql` and `deno` are not installed on Android.
- **Open Blockers / Questions:**
  - None. Ready for Milestone 3 on confirmation.
- **Exact Next Steps:**
  1. Start Milestone 3.1 in `docs/TASKS.md`: build `packages/core/src/parsers/notifications/` and Android native `NotificationListenerService` Expo module.

### Session 003 (2026-12-03)

- **Completed:**
  - Implemented Milestone 1.1 in `@kirafin/core`: `math/rounding.ts`, `math/money.ts`, `math/calculator.ts`, `math/uuid.ts`, `budget/paydayCycle.ts`, `budget/budgetEngine.ts`, `ledger/walletBalance.ts`, `parsers/transferMatcher.ts`, `planning/splitEngine.ts`, `rules/autoCategory.ts`, `schemas/entities.ts`, and `i18n/defaultCategories.ts`.
  - Achieved 100% statement/line/function coverage on `packages/core/src/math/` (98.46% overall `@kirafin/core` statement coverage) across 27 Vitest tests.
  - Implemented Milestone 1.2 local persistence: Drizzle SQLite schema + WAL/foreign-key migration runner + atomic outbox repository in `apps/mobile/src/db/`, plus Dexie IndexedDB mirror + atomic repository + `fake-indexeddb` integration tests in `apps/web/src/db/` and `apps/web/tests/db.test.ts`.
  - Implemented Milestone 1.3 mobile shell & security: 5 Zustand stores (`apps/mobile/src/stores/`), PBKDF2-SHA256 salted PIN hashing + `expo-secure-store` + `expo-local-authentication` + progressive lockout + `AppState` auto-lock gate (`pinCrypto.ts`, `pinSecurity.ts`, `(auth)/pin-lock.tsx`, `_layout.tsx`), Bottom Nav + elevated `+` FAB (`(tabs)/_layout.tsx`), Home Dashboard (`(tabs)/index.tsx`), Quick-Add Calculator Keypad & Split Bill sheet (`quick-add/keypad.tsx`), Transactions Ledger (`(tabs)/transactions.tsx`), Wallets + Quick Reconcile (`(tabs)/wallets.tsx`), and Budget + Smart Auto-Categorization (`(tabs)/budget.tsx`).
- **Tests Run:**
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo lint --force` -> PASS (4/4 packages, 0 errors)
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo typecheck --force` -> PASS (4/4 packages, 0 errors)
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo test --force` -> PASS (4/4 packages, 40/40 Vitest tests passed)
  - `pnpm --filter @kirafin/core test:coverage` -> PASS (98.46% stmts, 100% `src/math/` stmts)
  - `pnpm --filter @kirafin/web build` (`next build --webpack`) -> PASS
- **Open Blockers / Questions:**
  - None. Ready for Milestone 2 on confirmation.
- **Exact Next Steps:**
  1. Start Milestone 2.1 in `docs/TASKS.md`: author `supabase/migrations/001_core_workspaces.sql` through `005_rls_policies.sql`.

### Session 002 (2026-12-03)

- **Completed:**
  - Installed `nodejs` (`v26.13.1`), `git` (`2.56.1`), `turbo` (`2.11.13`), and `pnpm` (`10.34.9`) on Antigravity Android (`aarch64`).
  - Copied the 24-file specification suite into `/storage/emulated/0/Projects/Kirafin`, initialized `git` on `main`, and configured `safe.directory` with `GIT_CONFIG_NOSYSTEM=1`.
  - Created root monorepo configuration: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `biome.json`, `.gitignore`, `.env.example`, and MIT `LICENSE`.
  - Scaffolded `@kirafin/core` (`packages/core/` with strict TS, Vitest, domain schemas/constants, `tests/domain.test.ts`).
  - Scaffolded `@kirafin/ui` (`packages/ui/` with WCAG-verified Light and Dark themes, typography, spacing, radii, motion tokens, `tests/tokens.test.ts`).
  - Scaffolded `@kirafin/mobile` (`apps/mobile/` with Expo SDK 55, Expo Router, `app.config.ts`, `.env.example`, Zod `env.ts`, `tests/env.test.ts`).
  - Scaffolded `@kirafin/web` (`apps/web/` with Next.js 16.5.0 App Router, Tailwind CSS v4, PWA manifest, `.env.example`, Zod `env.ts`, `tests/env.test.ts`, Light/Dark + balance mask toggle page).
  - Scaffolded `supabase/` (`config.toml`, `migrations/20261203000000_init_extensions.sql`, `functions/deno.json`, `functions/_shared/cors.ts`, `functions/_shared/errors.ts`, `seed.sql`).
  - Authored `.github/workflows/ci.yml`, `.github/workflows/android-apk.yml`, and `.github/workflows/supabase-check.yml`.
- **Tests Run:**
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo lint` -> PASS (4/4 packages, 0 errors, 0 warnings)
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo typecheck` -> PASS (4/4 packages, 0 errors)
  - `TURBO_BINARY_PATH="$PREFIX/bin/turbo" pnpm turbo test` -> PASS (4/4 packages: 10/10 Vitest assertions passed)
  - `pnpm --filter @kirafin/web build` (`next build --webpack`) -> PASS (static build succeeded)
- **Open Blockers / Questions:**
  - Waiting for CI and device QA after the hardening pass.
- **Exact Next Steps:**
  1. Begin Milestone 1.1 in `docs/TASKS.md`: implement minor-unit currency helpers (`formatMoney`, `parseMoneyInput`, `convertFxMinor`, `divideHalfUp`, `allocateExactShares`, `calculateInstallmentSchedule`) with 100% Vitest coverage in `packages/core/src/math/`.

### Session 001 (2026-12-03)

- **Completed:**
  - Analyzed reference feature set (`SAVVR`) and added functional recommendations (transfer auto-match, cashflow forecasting, latte factor, quick reconcile, split bill -> receivable, dynamic emergency fund, Zakat/charity/tax pockets, multi-format statement import/export, home widget).
  - Locked all product, architecture, security, UX, copywriting, and deployment requirements with the project owner.
  - Verified WCAG 2.x color contrast ratios mathematically for all Light and Dark palette pairings.
  - Authored all 24 English specification documents under `/storage/emulated/0/Documents/Kirafin/`.
- **Blockers / Prerequisites for Next Session:**
  - Antigravity Android currently needs `pkg install nodejs git` and `pnpm` before scaffolding M0 code.
  - GitHub repository URL and Supabase Free Tier project credentials will be needed when starting M0 CI and M2 Sync.
- **Exact Next Steps (Resume Here):**
  1. Run `pkg update && pkg install nodejs git` and install `pnpm`.
  2. Initialize git repository inside `/storage/emulated/0/Documents/Kirafin` (`GIT_CONFIG_NOSYSTEM=1`).
  3. Complete Milestone 0 tasks in `docs/TASKS.md` (workspace config, `packages/core`, `packages/ui`, `apps/mobile`, `apps/web`, GitHub Actions workflows).

---

## 5. Session Handoff Template (Copy for Future Sessions)

```markdown
### Session XXX (YYYY-MM-DD)

- **Completed:**
  - <file/module changed and verified with command output>
- **Tests Run:**
  - `<command>` -> PASS / FAIL
- **Open Blockers / Questions:**
  - <blocker or none>
- **Exact Next Steps:**
  1. <first concrete task from docs/TASKS.md>
```
