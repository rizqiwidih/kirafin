# Changelog: Kirafin

All notable changes to Kirafin are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Modern Fintech Minimalism UI/UX Redesign (`DESIGN.md`, `@kirafin/ui`, `apps/mobile`, `apps/web/src/app/globals.css`): Dark Charcoal (`#0E110E`) default canvas with WCAG AA Light Mode parity (`#F6F7F5`), Acid Lime (`#C8F71F`) CTAs, Olive (`#7A9A1E`) initials avatar, white interactive `@gorhom/bottom-sheet` sheets (`28px` top radius, `#D4D4D8` handle, `#F4F4F5` grouped options), `Plus Jakarta Sans` typography, `NestedCurrencyText`, `lucide-react-native` icons, custom `react-native-svg` illustrations, `expo-haptics`, `expo-image-manipulator` card crop, and dedicated Settings Hub (`apps/mobile/app/settings/index.tsx`).
- First-Install Onboarding & Zero-Flicker Route Guard (`apps/mobile/app/onboarding/`): AsyncStorage-persisted `hasCompletedOnboarding` & `nickname` hydration gate (`resolveInitialRoute`), 4-slide Dark Canvas welcome carousel, nickname & quick first-wallet setup, optional cloud sign-in / 6-digit PIN step, and contextual notification permission bottom sheet before Home.
- Android In-App Auto-Update (`apps/mobile/src/services/updateService.ts`, `UpdateAvailableSheet.tsx`): semantic version comparison against GitHub Releases `/releases/latest`, `createDownloadResumable` APK download with `0-100%` Acid Lime progress bar, `IntentLauncher` package installer flow, `REQUEST_INSTALL_PACKAGES` permission, startup check, and manual `"Cek Pembaruan"` button in Settings.

### Fixed

- Android NFC E-Money `"Unrecognized"` Read Failure (`apps/mobile/modules/kirafin-nfc-emoney/`, `packages/core/src/parsers/emoney/decoder.ts`, `apps/mobile/app/wallets/scan-emoney.tsx`): added `EXTRA_READER_PRESENCE_CHECK_DELAY`, `TagLostException` stabilization retries, ISO 7816 `61xx` `GET RESPONSE` chaining, expanded multi-AID & FeliCa probing (Mandiri e-money, BCA Flazz Gen 1/2, BNI TapCash CEPAS, BRI BRIZZI DESFire, JakCard, MegaCash, KMT Commuter), and structured error codes mapped to actionable Bottom Sheet states.
- Aligned `supabase/functions/deno.json` import mapping for `@supabase/supabase-js` to satisfy Deno 2.x `no-import-prefix` lint, updated `zod` (`^4.6.6`) with `tinypool` and `decode-uri-component` overrides to pass `pnpm audit --audit-level=high`, fixed `secrets` conditional syntax in `.github/workflows/android-apk.yml`, pinned `react-native-screens` (`~4.23.0`) and `react-native-safe-area-context` (`~5.6.2`) to Expo SDK 55 compatibility, configured `expo-module-gradle-plugin` in `kirafin-notif-listener` and `kirafin-nfc-emoney`, switched `.github/workflows/android-apk.yml` to build standalone bundled `assembleRelease` APKs with job-level `EXPO_PUBLIC_*` env vars so sideloaded builds run offline without Metro, and added `expo-crypto` `globalThis.crypto` Hermes polyfill (`apps/mobile/src/polyfills/crypto.ts`) loaded at app and widget boot.

### Added (Previous)

- Milestone 6 Web Companion Responsive Shell & Ledger Parity: `WebAppShell.tsx` (`aria-expanded` collapsible desktop sidebar, `<640px` mobile bottom bar, focus-trapped & `Escape`-dismissable slide-over drawer, skip-to-main link, persisted Dark/Light theme switcher), `--danger` and `--positive` WCAG CSS variables in `globals.css`, plus `/transactions` and `/budget` Web routes and expanded Dexie v5 media/soft-delete tests.
- Automated rolling GitHub Pre-release publishing (`latest-debug`) in `.github/workflows/android-apk.yml` so every `main` build publishes `kirafin-latest-debug.apk` and its `.sha256` checksum directly under GitHub Releases.
- Milestone 5.5 Wallet Customization, OS Reminders, Extended Assets & NFC E-Money: `006_wallets_cards_emoney_assets.sql` (`wallet_groups`, `paylater`, `e_money`, `silver`/`etf`/`bond`, `nfc_emoney`), local DB v5 with on-device-only `wallet_local_media`, 2-step Indonesian preset Add-Wallet wizard, tabbed Edit Wallet (`General`/`Appearance` with ISO `1.586:1` photo crop & WCAG Auto text contrast), Home FX ticker & Recorded Balance Breakdown, guided `expo-notifications` due-date reminder scheduler with masked lockscreen defaults, Android Kotlin module `kirafin-nfc-emoney`, and pure TS APDU/FeliCa decoders for Mandiri e-money, BCA Flazz, BNI TapCash, BRI BRIZZI, JakCard, MegaCash, and KMT Commuter.
- Milestone 5 Market Rates Edge Function (`supabase/functions/market-rates/index.ts`) with free FX (6h TTL) and CoinGecko crypto/gold spot (30m TTL) Postgres caching plus stale fallback, added to `supabase-check.yml`.
- Milestone 5 Pure Portfolio, Analytics, Planning & Statement Engines in `@kirafin/core`: multi-currency investment valuation with `Manual Override` vs `Live API`, payday cashflow forecast, 4-pillar Financial Health Score (`0-100`), Latte Factor & `1.5x` anomaly detector, dynamic `3x/6x/12x` emergency fund target, Zakat/Charity/Tax income pockets, daily streak & net-worth tiers, and `fflate`-based CSV/XLSX/Indonesian Bank PDF statement parsers and exporters (including printable PDF monthly reports).
- Milestone 5 Mobile & Web Schema v4 and Screens: local SQLite/Dexie persistence (`investment_holdings`, `goals`, `bills_subscriptions`, `allocation_pockets`, `market_rates`, `gamification_stats`) plus Investments & Forex, Financial Planning, Analytics Reports, and Multi-Format Import/Export screens.
- Milestone 4 AI Edge Functions in `supabase/functions/`: AES-256-GCM key encryption (`_shared/crypto.ts`), SSRF & private IP guard (`_shared/ssrf.ts`), admin-only `/models` discovery (`ai-models/index.ts`), and authenticated OpenAI-compatible gateway (`ai-proxy/index.ts`) supporting `chat`, `parse_text`, `parse_receipt`, and `monthly_review` with Vision-to-OCR-text fallback and single JSON repair retry.
- Milestone 4 Core AI & Bilingual 5-Persona Copy Engine (`packages/core/src/ai/` and `src/i18n/dictionary.ts`): Zod draft contracts, PII privacy redactor, OpenAI provider presets, and 10-variant bilingual (`id`/`en` x `silly`, `professional`, `formal_brief`, `casual_friendly`, `toxic`) copy dictionary verified for 100% key parity and safety boundaries.
- Milestone 4 Mobile & Web AI UX: Admin Custom AI Provider Settings (`/ai/settings`, `/settings/ai`), Kira Chat (`/ai/chat`, `/ai`) with confirmable `kirafin_draft` transaction cards, and Language & Tone Persona Settings (`/settings/language-tone`) with live preview.
- Milestone 3 pure parsers in `@kirafin/core`: Android bank/e-wallet notification parser covering 13 Indonesian providers (BCA, Mandiri, BRI, BNI, BSI, Jago, SeaBank, Blu, GoPay, OVO, DANA, ShopeePay, LinkAja), local receipt & transfer-proof parser (`parseLocalReceiptOrTransferText`), and bilingual (`id`/`en`) slang voice parser (`parseVoiceTranscript`).
- Milestone 3 Android Native Capture & Local Fallbacks in `apps/mobile` and `apps/web`: custom Expo Kotlin module `kirafin-notif-listener` (`NotificationListenerService` with in-memory package privacy filter), SQLite/Dexie schema v3 (`notification_rules`, `notification_drafts`), Notification Rules & Draft Queue screens with 1-tap Auto-Save Undo, ML Kit OCR + Tesseract.js OCR, OS Speech-to-Text + Web Speech API, Android `ACTION_SEND` Share Intent routing with duplicate hash warning, and Android `KirafinSafeToSpendWidget` Home Screen Widget.
- Milestone 2 PostgreSQL schema & RLS in `supabase/migrations/`: `001_core_workspaces.sql` through `005_rls_policies.sql` with `get_workspace_role`, `can_access_wallet`, `workspace_ai_config_public` security-invoker view, and `supabase/tests/rls.sql`.
- Milestone 2 sync & Edge Functions: Last-Write-Wins tie-breaker and PostgREST field mappers in `@kirafin/core`, atomic `supabase/functions/invite-redeem/index.ts`, Outbox Push + Delta Pull + Realtime listeners on Mobile (`apps/mobile/src/services/syncEngine.ts`, `outboxPush.ts`) and Web (`apps/web/src/lib/syncEngine.ts`) with derived balance recomputation and 403 conflict isolation.
- Milestone 2 Auth, Multi-Workspace & Role UX: Supabase Email + Google OAuth (`(auth)/login`, `(auth)/register`, Web SSR `proxy.ts` + `/auth/callback`), sign-out local data wipe (`SQLite`/`Dexie` + Zustand), Workspace Switcher & Creator, Member Role Manager, Child Wallet Assignment Checklist, `KRF-XXXXXX` Invite Code + Link + QR Code screens (`QrMatrixView.tsx`, `QrCodeSvg.tsx`, `/workspaces`, `/join/[code]`).
- Milestone 1 pure TypeScript domain engine in `@kirafin/core`: minor-unit currency math (`formatMoney`, `parseMoneyInput`, `convertFxMinor`, `divideHalfUp`, `allocateExactShares`, `calculateInstallmentSchedule`, `evaluateCalculatorExpression`, `generateUuidV7`), payday cycles with month-end clamping and weekend shifts, 50/30/20 allocation and Daily Safe-to-Spend calculations, wallet balance recomputation, 15-minute internal transfer auto-matcher, split transaction and split bill engines, ReDoS-safe auto-categorization matcher, Zod entity/outbox schemas, and bilingual (`id`/`en`) default category seeds.
- Milestone 1 local persistence in `apps/mobile/src/db/` (Drizzle ORM + `expo-sqlite` migration runner + atomic `sync_outbox` repository) and `apps/web/src/db/` (Dexie IndexedDB mirror + `fake-indexeddb` integration tests).
- Milestone 1 mobile shell & security in `apps/mobile`: 5 Zustand stores (`usePrivacyStore` defaulting `isBalanceVisible = false`), PBKDF2-SHA256 salted 6-digit PIN + Biometric lock with progressive lockout and background auto-lock gate, 4-tab bottom bar with elevated `+` FAB, Home Dashboard, Quick-Add Calculator Keypad & Split Bill sheet, Transactions Ledger, Wallets + Quick Reconcile, and Budget + Auto-Category rules manager.
- Milestone 0 monorepo foundation (`pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `biome.json`, `.gitignore`, `.env.example`, MIT `LICENSE`).
- `@kirafin/core` package with strict TypeScript config, Vitest setup, core domain schemas/constants, and initial unit tests.
- `@kirafin/ui` package with WCAG AA Light and Dark themes, typography, spacing, radii, motion tokens, and automated contrast verification tests.
- `@kirafin/mobile` Expo SDK 55 + Expo Router scaffold with `app.config.ts`, `.env.example`, and Zod runtime env validation.
- `@kirafin/web` Next.js 16 App Router + Tailwind CSS v4 PWA scaffold with `.env.example`, Zod runtime env validation, Light/Dark theme toggle, and masked balance default (`••••••`).
- `supabase/` baseline (`config.toml`, `migrations/20261203000000_init_extensions.sql`, `functions/_shared/cors.ts`, `functions/_shared/errors.ts`, `functions/deno.json`, `seed.sql`).
- GitHub Actions CI/CD workflows (`.github/workflows/ci.yml`, `android-apk.yml`, `supabase-check.yml`).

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
