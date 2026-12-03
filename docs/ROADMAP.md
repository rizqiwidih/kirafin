# Product Roadmap: Kirafin

Kirafin is delivered through **feature-based milestones** rather than rigid calendar deadlines. Every milestone ends with a runnable, tested vertical slice that passes all strict quality gates in `docs/TEST-PLAN.md`.

## Milestone Overview

```mermaid
flowchart LR
    M0["M0: Foundation & CI"] --> M1["M1: Core Offline Ledger & Budget"]
    M1 --> M2["M2: Sync, Family Roles & Auth"]
    M2 --> M3["M3: Android Native Capture & Widget"]
    M3 --> M4["M4: Kira Custom AI & 5 Personas"]
    M4 --> M5["M5: Assets, Forecast, Analytics & Import/Export"]
    M5 --> M6["M6: Web Companion Polish & v1.0 Release"]
```

---

## Milestone 0: Monorepo Foundation, Tooling & CI Skeleton (`v0.1.0-alpha`)

**Goal:** Establish a healthy monorepo runnable inside Antigravity Android (`aarch64`) with automated GitHub Actions verification and APK pipeline readiness.

- Initialize pnpm + Turborepo workspace (`apps/mobile`, `apps/web`, `packages/core`, `packages/ui`, `supabase/`).
- Configure strict TypeScript, Biome formatting/linting, Vitest test runner, and shared `@kirafin/ui` WCAG-verified Light/Dark tokens.
- Set up GitHub Actions `ci.yml` (typecheck, lint, test, web build) and `android-apk.yml` (Expo prebuild + debug APK artifact build).

## Milestone 1: Core Offline Ledger, Fast Input & Budgeting (`v0.2.0`)

**Goal:** Deliver a complete, ultra-fast offline personal finance tracker usable immediately with zero network or AI setup.

- Integer minor-unit currency engine (`packages/core/src/math`), payday cycle calculator, 50/30/20 engine, and Safe-to-Spend engine with 100% unit test coverage.
- Local Expo SQLite + Drizzle schema (`apps/mobile`) and Dexie schema (`apps/web`).
- Mobile shell: 4-tab bottom navigation + central `+` Quick-Add FAB, Calculator Keypad, last-category shortcuts, default masked balance (`••••••`), Light/Dark theme switcher.
- Wallets (`cash`, `bank`, `e_wallet`, `credit_card` + installments), recurring rules, split transactions, split bills (auto-creating receivables), quick balance reconciliation, and automatic internal transfer detection.
- Category budgets with 80% / 100% warnings and Smart Auto-Categorization keyword/regex rules.
- Mandatory mobile 6-digit PIN + Biometric App Lock.

## Milestone 2: Supabase Cloud Sync, Multi-Workspace & Family Roles (`v0.3.0`)

**Goal:** Enable personal, couple, and family collaboration with strict role enforcement and automatic offline-to-online sync.

- Supabase PostgreSQL migrations and complete Row Level Security (RLS) policies, including `child_wallet_assignments` isolation.
- Supabase Auth with Email/Password and Google Sign-In on mobile and web.
- Deterministic Outbox Push + Delta Pull Sync Engine and active-workspace Supabase Realtime subscriptions.
- Multi-workspace switcher (`Personal`, `Couple`, `Family`), role management (`admin`, `co_admin`, `child`, `viewer`), and `invite-redeem` Edge Function supporting Invite Code, Deep Link, and QR Code.

## Milestone 3: Android Native Capture, Local Fallbacks & Widget (`v0.4.0`)

**Goal:** Eliminate daily manual entry friction on Android while keeping all notification and OCR/speech parsing functional offline.

- Native Kotlin `kirafin-notification-listener` Expo module supporting built-in Indonesian banks & e-wallets (BCA, Mandiri, BRI, BNI, BSI, Jago, SeaBank, Blu, GoPay, OVO, DANA, ShopeePay, LinkAja) plus Custom Regex Parser Builder with live tester.
- Settings master toggle plus `Auto-Save Immediately (with Undo badge)` vs `Draft Confirmation Queue` mode switch.
- On-device ML Kit OCR + local deterministic receipt/transfer parser and native OS Speech-to-Text + Indonesian/English slang voice parser.
- Android Share Intent handler (import transfer/QRIS screenshots shared from WhatsApp/Gallery) with duplicate hashing.
- Resizable Android Home Screen Widget showing masked/unmasked Safe-to-Spend and 1-tap `Add`, `Voice`, `Scan` actions.

## Milestone 4: Kira Custom AI Provider & Bilingual 5-Persona System (`v0.5.0`)

**Goal:** Deliver bring-your-own OpenAI-compatible AI for individuals and families with full bilingual personality customization.

- Supabase Edge Functions: `ai-proxy` (AES-256-GCM encrypted key storage, SSRF protection, role-scoped context, automatic Vision-to-OCR-text fallback) and `ai-models` (live `/models` discovery + manual model ID fallback).
- Admin-only Custom AI Provider Settings screen (Base URL presets + custom input, encrypted API key, Fetch Models button, 1 primary model selector, toggleable AI Privacy Mode).
- Kira Chat screen with grounded workspace metrics, inline confirmable `kirafin_draft` transaction cards, AI-enhanced multi-item voice parsing, AI receipt parsing, and monthly reviews.
- Complete bilingual (`id` / `en`, auto-detect device locale + manual override) copywriting dictionary across all 5 personas (`silly`, `professional`, `formal_brief`, `casual_friendly`, `toxic`) wired to interactive UI copy and Kira prompts.

## Milestone 5: Investments, Multi-Currency, Forecasting, Analytics & Import/Export (`v0.6.0`)

**Goal:** Complete every advanced financial planning, analytics, and data portability capability.

- `market-rates` Edge Function (free FX + gold/crypto/stock API cache) layered with per-holding manual price overrides.
- Investment & multi-currency portfolio screen (Gold/Antam, stocks, mutual funds, crypto, forex with unrealized P&L).
- Cashflow Forecasting chart through next payday, Financial Calendar, 6-month Cashflow Trends, Weekday-vs-Weekend breakdown, and transparent 0 to 100 Financial Health Score.
- Latte Factor leak detector, anomaly spike alerts, Subscription & Bill Tracker with price-hike detection and H-3 / H-1 local notifications.
- Dynamic Emergency Fund calculator (3x/6x/12x trailing 3-month `Needs`), optional Allocation Pockets (Zakat, Charity, Tax auto-split on income), Savings Goals, Debts/Receivables partial repayment ledger, and toggleable Gamification (daily streak + Net Worth tiers).
- Full Import (CSV, `.xlsx`, Indonesian bank PDF e-statements with duplicate detection) and Export (CSV, `.xlsx`, printable PDF monthly report, JSON snapshot).

## Milestone 5.5: Wallet Card Customization, PayLater & Groups, OS Reminders, Extended Assets & NFC E-Money (`v0.7.0`)

**Goal:** Deliver tactile Indonesian wallet ergonomics, device-scheduled due-date notifications, broader investment classes, and offline Android NFC e-money card scanning before final web polish.

- **Database Migration 006 & Local Schema v5:** `wallet_groups` table with RLS, `paylater` & `e_money` wallet types, `include_in_total_balance`, appearance metadata (`text_color_mode`, `show_name_on_card`, `show_logo_on_card`), NFC card fields (`emoney_issuer`, `card_uid_hash`, `card_last4`, `last_nfc_synced_at`), `wallet_local_media` local-only table, extended `asset_class` (`silver`, `etf`, `bond`), and `tx_source = 'nfc_emoney'`.
- **Edit Wallet & Preset Add-Wallet Wizard:** tabbed Edit Wallet (`General` / `Appearance`) with `1.586:1` live card preview, local-only card photo crop (`1260 x 794 px`) and square logo (`256 x 256 px`), Auto/Light/Dark WCAG text contrast, 2-step Indonesian bank/e-wallet preset grid with auto-notification badge, PayLater & Wallet Groups, Recorded Balance Breakdown sheet, and optional Home header FX ticker.
- **OS Scheduled Due-Date Reminders:** guided notification permission bottom sheet and `expo-notifications` scheduler for H-1 recurring bills, 80% budget warnings, and H-3 credit card / PayLater due dates with lockscreen amount masking (default hidden) and bilingual 5-persona copy.
- **Extended Net Worth Assets:** add `ETF`, `Silver` (live CoinGecko spot + manual override), and `Bonds` to Investments & Net Worth with zero paywalls.
- **Android NFC E-Money Scanner:** native Kotlin module `kirafin-nfc-emoney` (`IsoDep`/`NfcF`) + pure TypeScript APDU/FeliCa decoders for Mandiri e-money, BCA Flazz, BNI TapCash, BRI BRIZZI, JakCard, MegaCash, and KMT Commuter with collapsible E-Money Card Stack and Scan Result Preview Sheet (deduplicated chip history + automatic balance-delta fallback).

## Milestone 6: Companion Web PWA Polish, Full QA Audit & `v1.0.0` Release

**Goal:** Achieve full feature parity on desktop/mobile web, pass every security and accessibility audit, and ship the first stable MIT open-source release.

- Responsive Next.js PWA (`apps/web`) desktop sidebar shell, multi-column analytics, bulk statement import wizard, keyboard accessibility, and WCAG AA Light/Dark parity audit.
- End-to-end RLS penetration tests (`child` wallet isolation, SSRF blocking, AI key non-leakage), offline conflict stress tests, and signed Release APK pipeline on GitHub Releases.
- Publish `v1.0.0` release notes, MIT open-source documentation check, and deploy free-tier web companion to Vercel / Cloudflare Pages.
