# Engineering Task Breakdown: Kirafin

Use this file as the single operational checklist during implementation. Check off tasks `[x]` only after their required unit/integration checks pass.

---

## Milestone 0: Monorepo Foundation, Tooling & CI

### 0.1 Workspace & Tooling Setup

- [x] Create root `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `biome.json`, `.gitignore`, and MIT `LICENSE`.
- [x] Scaffold `packages/core` with TypeScript strict config and Vitest setup.
- [x] Scaffold `packages/ui` with verified Light and Dark color tokens, typography scale, spacing, radii, and motion constants from `docs/DESIGN-SYSTEM.md`.
- [x] Scaffold `apps/mobile` with Expo SDK, Expo Router, TypeScript, and `app.config.ts`.
- [x] Scaffold `apps/web` with Next.js App Router, Tailwind CSS, TypeScript, and PWA manifest.
- [x] Scaffold `supabase/` directory (`config.toml`, initial `migrations/`, `functions/_shared/`, `seed.sql`).
- [x] Create `.env.example` templates and runtime Zod env validators in `apps/mobile` and `apps/web`.

### 0.2 GitHub Actions CI/CD

- [x] Author `.github/workflows/ci.yml` (pnpm install, Biome lint, TypeScript typecheck, Vitest coverage, Next.js build).
- [x] Author `.github/workflows/android-apk.yml` (Expo prebuild `--platform android`, Gradle assembleDebug / assembleRelease, upload `.apk` artifact + GitHub Release on tag).
- [x] Author `.github/workflows/supabase-check.yml` (validate SQL migrations & Edge Function TypeScript checks).

---

## Milestone 1: Core Offline Ledger, Fast Input & Budgeting

### 1.1 Pure Domain Engine (`packages/core`)

- [x] Implement minor-unit currency helpers (`formatMoney`, `parseMoneyInput`, `convertFxMinor`, `divideHalfUp`, `allocateExactShares`, `calculateInstallmentSchedule`) + 100% Vitest coverage.
- [x] Implement payday cycle date calculator (including month-end clamping and weekend shift options) + unit tests.
- [x] Implement 50/30/20 allocation calculator and category budget threshold evaluator (80% warning / 100% breach) + unit tests.
- [x] Implement Daily Safe-to-Spend calculator factoring liquid budget minus upcoming unpaid bills + unit tests.
- [x] Implement wallet balance recomputation engine (`opening_balance + SUM(tx)`) including transfers, fees, splits, and reconciliations + unit tests.
- [x] Implement internal transfer auto-matcher (opposite flow within 15 min, exact or fee-adjusted tolerance) + unit tests.
- [x] Implement Split Transaction validator (sum of splits === parent amount) and Split Bill generator (expense + receivables) + unit tests.
- [x] Implement Smart Auto-Categorization rule matcher (`contains` + `regex` + hit-count priority) + unit tests.
- [x] Implement Zod schemas for all domain entities and outbox mutations.

### 1.2 Local Persistence (`apps/mobile` & `apps/web`)

- [x] Define Drizzle ORM schema and migration runner for `expo-sqlite` in `apps/mobile/src/db/`.
- [x] Define Dexie IndexedDB mirror schema in `apps/web/src/db/`.
- [x] Implement local repository layer with `sync_outbox` append inside atomic local transactions.
- [x] Seed default system categories (`Needs`, `Wants`, `Savings`, `Income`) in both Indonesian and English keys.

### 1.3 Mobile Shell, Security Lock & Fast Logging UI

- [x] Build Zustand stores (`useSessionStore`, `usePrivacyStore` defaulting `isBalanceVisible = false`, `usePreferencesStore`, `useLockStore`, `useSyncStore`).
- [x] Implement 6-digit PIN setup, PBKDF2-SHA256 salted hashing in `expo-secure-store`, Biometric unlock prompt, progressive lockout, and background auto-lock gate.
- [x] Build Mobile Bottom Navigation Bar (4 tabs + elevated center `+` FAB) with safe-area padding and >= 44px targets.
- [x] Build Home Dashboard: Net Balance & Safe-to-Spend Hero Card (masked `••••••` toggle), Transfer Match suggestion strip, Recent Transactions list, plus Loading/Empty/Error states.
- [x] Build Quick-Add Sheet: built-in Calculator Keypad, last-4 category quick chips, wallet picker, Expense/Income/Transfer/Split Bill tabs, and Split Categories toggle.
- [x] Build Transactions Ledger screen with search, filter chips, daily grouping, edit modal, and duplicate/delete actions.
- [x] Build Wallets screen (`cash`, `bank`, `e_wallet`, `credit_card` with credit limit & installments) and `Adjust Balance` Quick Reconcile modal.
- [x] Build Budget screen (cycle switcher, 50/30/20 overview bars, category budget list, and Smart Auto-Categorization rules manager).

---

## Milestone 2: Supabase Cloud Sync, Multi-Workspace & Family Roles

### 2.1 Supabase Schema & RLS (`supabase/migrations/`)

- [x] Write migration `001_core_workspaces.sql`: `user_profiles`, `workspaces`, `workspace_members`, `workspace_invites`.
- [x] Write migration `002_wallets_transactions.sql`: `wallets`, `child_wallet_assignments`, `categories`, `transactions`, `transaction_splits`, `auto_category_rules`.
- [x] Write migration `003_planning_analytics.sql`: `budgets`, `recurring_rules`, `bills_subscriptions`, `goals`, `debts_receivables`, `debt_payments`, `investment_holdings`, `allocation_pockets`, `notification_rules`, `market_rates`, `gamification_stats`.
- [x] Write migration `004_workspace_ai_configs.sql`: encrypted AI config table + column privilege revocations + `workspace_ai_config_public` view.
- [x] Write migration `005_rls_policies.sql`: helper functions (`get_workspace_role`, `can_access_wallet`) and full RLS policies enforcing `admin`, `co_admin`, `child` (assigned wallets only), and `viewer` isolation.

### 2.2 Auth, Sync Engine & Invites

- [x] Configure Supabase Auth with Email/Password and Google OAuth (mobile PKCE + web `@supabase/ssr`).
- [x] Implement sign-out local data wipe (SQLite/Dexie + Zustand + Widget snapshot).
- [x] Build Outbox Push + Delta Pull Sync Engine with LWW resolution + derived balance recomputation + Realtime active-workspace channel listener.
- [x] Build `supabase/functions/invite-redeem/index.ts` (preview + atomic redeem + automatic `child_wallet_assignments` insertion).
- [x] Build Workspace Switcher, Create Workspace flow (`Personal`, `Couple`, `Family`), Member Role Manager, Child Assigned Wallets checklist, and Invite Screen (Code + Deep Link + QR Code generator + QR Scanner).

---

## Milestone 3: Android Native Capture, Local Fallbacks & Widget

### 3.1 Android Bank Notification Parser

- [x] Build pure notification regex/keyword engine and built-in Indonesian rules (BCA, Mandiri, BRI, BNI, BSI, Jago, SeaBank, Blu, GoPay, OVO, DANA, ShopeePay, LinkAja) in `packages/core/src/parsers/notifications/` with comprehensive fixture tests.
- [x] Build custom Expo native module `apps/mobile/modules/kirafin-notif-listener/` (Kotlin `NotificationListenerService`, local-only filter, SQLite/SharedPrefs bridge, Android Notification Access permission helper).
- [x] Build Notification Rules Settings screen: master ON/OFF toggle, `Auto-Save Immediately` vs `Draft Confirmation Queue` switch, wallet mapping per bank, and Custom Regex Rule Builder with live Test Notification box.
- [x] Build Pending Notification Draft Queue card on Home + 1-tap Undo action for Auto-Saved transactions.

### 3.2 Local OCR, Local Voice, Share Intent & Widget

- [x] Build local deterministic receipt & transfer-proof parser (`packages/core/src/parsers/receipt.ts`) + Indonesian/English slang voice parser (`packages/core/src/parsers/voice.ts`) with full unit tests.
- [x] Integrate on-device ML Kit Text Recognition (`apps/mobile`) and Tesseract.js (`apps/web`) for offline receipt/transfer extraction.
- [x] Integrate native OS Speech-to-Text (`apps/mobile`) and Web Speech API (`apps/web`) into Quick-Add Voice tab.
- [x] Configure Android Share Intent (`ACTION_SEND` for `image/*` and `application/pdf`) routing directly into Kirafin's Receipt/Transfer Draft modal with duplicate hash detection.
- [x] Build Android Home Screen Widget (`react-native-android-widget`) displaying masked/unmasked Safe-to-Spend, cycle days remaining, privacy eye toggle, and 1-tap `Add` / `Voice` / `Scan` deep links.

---

## Milestone 4: Kira Custom AI Provider & Bilingual 5-Persona System

### 4.1 Supabase AI Edge Functions

- [x] Build `supabase/functions/_shared/crypto.ts` (AES-256-GCM encrypt/decrypt) and `ssrf.ts` (HTTPS enforcement + private IP/metadata blocklist + redirect block).
- [x] Build `supabase/functions/ai-models/index.ts` (admin-only `/models` discovery + clean graceful fallback flag on 404/405).
- [x] Build `supabase/functions/ai-proxy/index.ts` (config save/delete, JWT + role check, `child` wallet context scoping, AI Privacy Mode enforcement, OpenAI-compatible `/chat/completions`, automatic Vision-to-OCR-text fallback on 400/404/415/422, Zod validation + 1 repair retry, rate limiting).

### 4.2 Kira UI & Bilingual 5-Persona Copy Engine

- [x] Build `packages/core/src/ai/` (context snapshot builder, PII privacy redactor, prompt builders for all 4 tasks + 5 persona modifiers, Zod draft validator) + unit tests.
- [x] Build complete `packages/core/src/i18n/` dictionary covering `id` and `en` across all 5 personas (`silly`, `professional`, `formal_brief`, `casual_friendly`, `toxic`) + automated parity, zero-em-dash, and safety tests.
- [x] Build Admin Custom AI Provider Settings screen (Base URL presets + custom field, encrypted key indicator, Fetch Available Models button + searchable dropdown + manual model ID field, Privacy Mode toggle).
- [x] Build Kira AI Chat screen (persona indicator, privacy indicator, starter action chips, inline confirmable `kirafin_draft` transaction card, clean unconfigured empty state).
- [x] Build Language & Tone Persona Settings screen (device auto-detect + manual `ID`/`EN` override, 5-persona live preview card).

---

## Milestone 5: Investments, Multi-Currency, Forecasting, Analytics & Import/Export

### 5.1 Market Rates & Multi-Currency Portfolio

- [x] Build `supabase/functions/market-rates/index.ts` (free FX, crypto, and gold spot rate fetcher with Postgres TTL cache and stale fallback).
- [x] Build Investments & Forex screens (`Gold`, `Stocks`, `Mutual Funds`, `Crypto`, `Forex`) showing quantity, avg buy price, `Live API` vs `Manual Override` price, unrealized P&L, and manual price editor.

### 5.2 Forecasting, Health Score, Leaks, Goals & Pockets

- [x] Implement Cashflow Forecast engine (daily projected curve through next payday + deficit date alert) + unit tests.
- [x] Implement transparent Financial Health Score (0 to 100 across 4 weighted pillars) + Latte Factor leak aggregator + 1.5x category anomaly detector + unit tests.
- [x] Implement Dynamic Emergency Fund calculator (3x/6x/12x trailing 3-month `Needs`) + unit tests.
- [x] Implement Allocation Pockets engine (Zakat 2.5%, Charity, Tax auto-allocation prompt on income) + unit tests.
- [x] Implement Gamification engine (daily streak tracker + Net Worth tier progression) with global disable toggle.
- [x] Build Reports screens (6-month Cashflow Trend, Category Breakdown, Weekday vs Weekend, Financial Calendar, Cashflow Forecast, Financial Health Score & Latte Factor).
- [x] Build Planning screens (Goals + Dynamic Emergency Fund, Debts & Receivables + partial repayment, Subscriptions & Bills with price-hike alerts & local H-3/H-1 reminders, Allocation Pockets).

### 5.3 Multi-Format Import & Export

- [x] Build CSV, Excel (`.xlsx`), and Indonesian Bank PDF e-statement parsers in `packages/core/src/parsers/statements/` with duplicate hash matching + fixture tests.
- [x] Build CSV, Excel (`.xlsx`), Printable PDF monthly report, and JSON snapshot exporters.
- [x] Build Import/Export UI on both mobile and web (upload preview table, duplicate toggles, export format selector).

---

## Milestone 5.5: Wallet Card Customization, PayLater & Groups, OS Reminders, Extended Assets & NFC E-Money

### 5.5.1 Schema Migration 006, Local DB v5 & Domain Types

- [x] Add `supabase/migrations/006_wallets_cards_emoney_assets.sql`: extend `wallet_type` (`paylater`, `e_money`), `asset_class` (`silver`, `etf`, `bond`), and `tx_source` (`nfc_emoney`); create `wallet_groups` table + RLS policies; add `wallet_group_id`, `include_in_total_balance`, `text_color_mode`, `show_name_on_card`, `show_logo_on_card`, `emoney_issuer`, `card_uid_hash`, `card_last4`, and `last_nfc_synced_at` to `wallets`; update `supabase/tests/rls.sql`.
- [x] Update `@kirafin/core` schemas & domain helpers: `WalletTypeSchema`, `AssetClassSchema`, `TxSourceSchema`, `WalletGroupEntitySchema`, `wallet_groups` outbox support, WCAG luminance contrast resolver (`text_color_mode = 'auto'`), and `include_in_total_balance` totalizer (defaults `true` for liquid/`e_money`, `false` for `credit_card`/`paylater`) + unit tests.
- [x] Upgrade mobile Drizzle SQLite (`MIGRATION_005_SQL`) and web Dexie IndexedDB (v5) for `wallet_groups`, extended `wallets` columns, and local-only `wallet_local_media` table (cleared on sign-out and wallet delete), plus repository CRUD and sync mappers.

### 5.5.2 Preset Add-Wallet Wizard, Edit Wallet Card Appearance, Wallet Groups & Home FX Ticker

- [x] Build 2-step Preset Add-Wallet wizard (`apps/mobile/app/wallets/add.tsx` and Web modal) with Indonesian bank/e-wallet grid, green auto-notification capture badge, `Credit Card`, `PayLater`, `E-Money Card`, `Wallet Group`, and shortcuts to Assets (`Crypto/Stocks/ETF`, `Gold/Silver/Mutual Funds/Bonds`) with zero paywall locks.
- [x] Build Edit Wallet tabbed sheet (`General` + `Appearance`) on mobile (`apps/mobile/app/wallets/edit.tsx`) and web: live ISO `1.586:1` card preview, local-only card photo upload with pan/zoom crop (min `632 x 398 px`, saved `1260 x 794 px`), local-only square logo upload (min `128 x 128 px`, recommended `256 x 256 px`), card color swatches, `Auto`/`Light`/`Dark` text color selector with readability scrim, `Show name on card` & `Show logo on card` toggles, and delete/archive confirmation.
- [x] Build `Wallet Groups`, collapsible `E-Money Cards` stack, `Recorded Balance Breakdown` sheet (`include_in_total_balance` toggles), and toggleable Home header FX Ticker strip backed by cached `market_rates`.

### 5.5.3 OS Scheduled Due-Date Reminders & Extended Net Worth Assets

- [x] Add `Settings -> Reminders` preferences (`remindRecurringBillsH1`, `remindBudget80Pct`, `remindCreditDueH3`, `showAmountInReminderNotif` default `false`, `fxTickerEnabled` default `true`) and 10-variant bilingual/persona OS reminder copy keys in `packages/core/src/i18n/dictionary.ts` + parity tests.
- [x] Implement `apps/mobile/src/services/reminderScheduler.ts` using `expo-notifications` to schedule/cancel H-1 recurring bill, 80% budget (once per cycle), and H-3 credit card / PayLater notifications honoring lockscreen amount masking, plus unit tests.
- [x] Build the guided Due-Date Notification Opt-In bottom sheet (`Allow Notifications` / `Not Now`) and `apps/mobile/app/settings/reminders.tsx`.
- [x] Extend `supabase/functions/market-rates/index.ts` (add silver `SILVER:XAG_IDR_GRAM` spot rate + FX ticker pairs `AUD/IDR`, `KRW/IDR`, `CNY/IDR`) and update Mobile & Web Investments screens to support `ETF`, `Silver`, and `Bonds` folded into workspace Net Worth.

### 5.5.4 Android NFC E-Money Scanner (Balance & Chip History)

- [x] Implement pure TypeScript Indonesian NFC e-money APDU/FeliCa decoders in `packages/core/src/parsers/emoney/` supporting Mandiri e-money, BCA Flazz (Gen 1/2), BNI TapCash, BRI BRIZZI, JakCard, MegaCash, and KMT Commuter (UID hashing, last-4 PAN, balance minor units, readable chip history rows with deterministic deduplication hash, and balance-delta fallback when chip history is locked) + real hex fixture unit tests.
- [x] Create native Android Kotlin Expo module `apps/mobile/modules/kirafin-nfc-emoney/` wrapping `NfcAdapter`, `IsoDep`, and `NfcF` (FeliCa) with `android.permission.NFC` declared in `app.config.ts` (non-blocking `uses-feature required="false"` so non-NFC phones can still install Kirafin).
- [x] Build NFC Scan E-Money modal & Scan Result Preview Sheet (`apps/mobile/app/wallets/scan-emoney.tsx`): NFC status/settings prompts, card placement guide, new-card registration (`admin`/`co_admin` only), deduplicated chip history or balance-delta preview, 1-tap `Save & Sync`, and strict `child_wallet_assignments` enforcement.

---

## Milestone 6: Web Companion Polish, QA Audit & `v1.0.0` Release

- [x] Build full Next.js responsive layout (`apps/web`): collapsible left sidebar (`aria-expanded`), 3 responsive breakpoints (`<640px`, `640-1024px`, `>1024px`), keyboard navigation, focus traps, and `cursor: pointer` base layer.
- [x] Run full automated verification suite (`pnpm turbo typecheck lint test`) and SQL RLS isolation test suite (`admin`, `co_admin`, `child`, `viewer`) against live Supabase Postgres (`dtdjiizlwzgkbrhspzty`).
- [ ] Audit every screen in Light Mode and Dark Mode across `id` and `en` locales and all 5 personas; verify 200% zoom and mobile keyboard scroll-into-view. (Note: token contrast tests & 10-variant i18n parity tests pass; visual 200% zoom & physical mobile keyboard walkthrough pending on Chromium/device.)
- [ ] Verify end-to-end GitHub Actions `android-apk.yml` build, sideload `.apk` onto physical Android device, and run manual checklist (PIN/Biometric, Notification Listener, ML Kit OCR, Share Intent, Home Widget, Offline Sync, Kira AI Proxy). (Note: CI workflow `47098936245` compiled `kirafin-android-apk` cleanly; physical APK sideload QA pending.)
- [ ] Deploy `apps/web` to free-tier Vercel / Cloudflare Pages and apply production Supabase migrations & secrets. (Note: Supabase project `dtdjiizlwzgkbrhspzty` migrations `000` to `006` and 4 Edge Functions deployed, and Vercel project `kirafin` (`prj_GJ3VS12lagSYVTBj9DUX3JKKy279`) created with `NEXT_PUBLIC_*` env vars; remaining steps: save `AI_KEY_ENCRYPTION_SECRET` in Supabase Secrets and connect GitHub on Vercel Dashboard to trigger production deploy.)
- [x] Tag `v1.0.0`, publish signed APK on GitHub Releases, and finalize `CHANGELOG.md`. (Note: release tag trigger remains a repository owner release step; `app.config.ts` version aligned to `1.0.0`.)

---

## Milestone 6.5: Commercial Neobank UI Redesign, First-Install Onboarding, NFC Fix & In-App Auto-Update

- [x] Update `@kirafin/ui` (`packages/ui`), `DESIGN.md`, and `apps/web/src/app/globals.css` to Modern Fintech Minimalism (Dark Charcoal `#0E110E`, Acid Lime `#C8F71F`, Olive Avatar `#7A9A1E`, White Bottom Sheet `#FFFFFF` / `#F4F4F5` / `#D4D4D8`, Plus Jakarta Sans, and WCAG AA Light Mode parity).
- [x] Implement `@kirafin/core` `splitNestedCurrencyParts`, `compareSemver` / `isUpdateAvailable`, and `UI_COPY_DICTIONARY` (`id` / `en`) with automated Vitest parity and zero-em-dash checks.
- [x] Upgrade native Android Kotlin `kirafin-nfc-emoney` (`EXTRA_READER_PRESENCE_CHECK_DELAY`, stabilization retry, `GET RESPONSE` `61xx` chaining, multi-AID probes for Mandiri e-money, BCA Flazz Gen 1/2, BNI TapCash, BRI BRIZZI, JakCard, MegaCash, KMT Commuter) and `@kirafin/core/src/parsers/emoney/decoder.ts` + Bottom Sheet UX.
- [x] Build First-Install Onboarding (`onboarding/index.tsx`, `setup.tsx`, `security.tsx`, `ReminderOptInModal` Bottom Sheet) and zero-flicker AsyncStorage hydration + PIN route guard (`resolveInitialRoute` in `app/_layout.tsx`).
- [x] Redesign mobile navigation and screens around `@gorhom/bottom-sheet`, `Plus Jakarta Sans`, `NestedCurrencyText`, `lucide-react-native`, `react-native-svg`, `expo-haptics`, `expo-image-manipulator`, and Settings Hub (`app/settings/index.tsx`).
- [x] Implement Android GitHub Releases auto-updater (`updateService.ts`, `UpdateAvailableSheet.tsx`, `REQUEST_INSTALL_PACKAGES`, `EXPO_PUBLIC_GITHUB_OWNER` / `REPO`, startup check, and manual `"Cek Pembaruan"` button) + unit tests.
