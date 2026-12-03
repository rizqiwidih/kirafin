# Product Requirements Document (PRD): Kirafin

## 1. Product Summary

Kirafin is an open-source (MIT) finance manager for individuals, couples, and families. It solves the main reason people stop tracking money: high daily friction, messy shared household spreadsheets, and rigid commercial apps locked behind paid subscriptions or fixed AI providers.

Kirafin delivers two synchronized clients from one monorepo:

- **Mobile app (`apps/mobile`, React Native / Expo):** built for sub-5-second daily capture, offline reliability, Android bank/e-wallet notification capture, on-device OCR/speech fallbacks, biometric/PIN lock, Android Share Intent, and Home Screen Widgets.
- **Web companion (`apps/web`, Next.js PWA):** built for comfortable desktop and cross-device access, deep monthly analytics, bulk bank statement imports (CSV, Excel, PDF), and family workspace administration.

## 2. Target Users and Personas

1. **Individual Tracker (Personal Workspace):** wants fast daily logging, automatic Android bank/e-wallet capture, daily Safe-to-Spend visibility, emergency fund tracking, and zero friction when offline.
2. **Couple (Shared Workspace):** shares living expenses, groceries, rent, and joint savings goals without maintaining separate manual ledgers.
3. **Household / Family (Multi-Role Workspace):** parents manage household budgets, recurring bills, and a shared AI provider config while assigning dedicated allowance wallets to children (`child` role) or read-only reporting access to relatives (`viewer` role).

## 3. Core Product Principles

- **Offline-first by default:** logging a transaction works instantly with no network connection and syncs automatically to Supabase once online.
- **Zero mandatory AI dependency:** every ledger, budget, notification parser, forecasting, and analytics feature runs deterministically without an AI API key.
- **Bring-Your-Own AI (OpenAI-compatible):** workspace admins connect any OpenAI-compatible Base URL, API key, and model without vendor lock-in.
- **Privacy by default on screen:** account balances are masked (`••••••`) on app launch until the user explicitly taps the visibility toggle.
- **No fabricated claims or filler:** every score, forecast, and insight comes directly from real user transactions.

## 4. Workspace Model and Role Permissions

Users can belong to multiple workspaces simultaneously (for example: one Personal workspace, one Couple workspace, and one Family workspace) and switch workspaces from the header switcher in one tap.

### Workspace Visibility Policy

- **No private wallets inside shared workspaces:** every wallet created in a workspace belongs to that workspace. Users who want private personal tracking simply switch to their Personal workspace.
- **No audit log:** the product intentionally omits edit-history audit trails to keep schemas lean and household usage low-friction.

### Role Matrix

| Capability                                  | `admin` | `co_admin` | `child`                | `viewer`       |
| ------------------------------------------- | ------- | ---------- | ---------------------- | -------------- |
| View all workspace wallets & transactions   | Yes     | Yes        | Assigned wallets only  | Yes            |
| Create / edit / delete transactions         | Yes     | Yes        | Assigned wallets only  | No             |
| Create / edit / delete wallets              | Yes     | Yes        | No                     | No             |
| Manage budgets, bills, goals, debts         | Yes     | Yes        | View assigned only     | View only      |
| Configure Custom AI Base URL, Key & Model   | Yes     | No         | No                     | No             |
| Invite / remove members & assign roles      | Yes     | No         | No                     | No             |
| Assign wallets to `child` members           | Yes     | No         | No                     | No             |
| Use Kira AI assistant (via workspace proxy) | Yes     | Yes        | Assigned wallets scope | Read-only chat |
| Export workspace reports                    | Yes     | Yes        | No                     | Yes            |

### Member Onboarding

Workspace admins invite members through three channels:

1. Short alphanumeric **invite code** (expirable and revocable).
2. Deep-linked **invite URL** (opens mobile app or web join page).
3. Scannable **QR code** (generated on device for in-person couple/family onboarding).

## 5. Complete Functional Requirements

### 5.1 Fast Transaction Logging

- **Calculator keypad:** built-in arithmetic (`+`, `-`, `×`, `÷`) directly on the amount input sheet.
- **Last-category quick chips:** surface the 4 most recently used categories and default last wallet.
- **Transaction types:** `expense`, `income`, `transfer`, `adjustment`.
- **Internal transfer auto-detection:** detects paired outflow from Wallet A and inflow to Wallet B (matching amount or differing only by a configurable transfer fee within a 15-minute window) and offers 1-tap merge into a single `transfer` record so cashflow totals stay accurate.
- **Quick balance reconciliation:** user enters the real physical/bank balance; Kirafin calculates the delta and records an explicit `adjustment` transaction ("Balance Adjustment / Untracked Delta").
- **Split transaction:** divide one purchase (for example a supermarket receipt) across multiple categories under one parent transaction.
- **Split bill:** split a shared meal/expense by equal share, percentage, or exact amounts; records the user's share as an expense and automatically creates `receivable` records for each participant's unpaid share.
- **Recurring transactions:** daily, weekly, biweekly, monthly, custom-day, or yearly schedules that auto-generate entries or surface due prompts.

### 5.2 Multi-Wallet, Card Customization, Multi-Currency, and Investments

- **Wallet types:** `cash`, `bank`, `e_wallet`, `credit_card`, `paylater`, `e_money` (physical contactless transit/e-money card), `investment`.
- **2-step preset Add-Wallet wizard:** quick-pick grid of major Indonesian banks & e-wallets (BCA, Mandiri, BRI, BNI, BSI, Jago, SeaBank, Blu, GoPay, OVO, DANA, ShopeePay, LinkAja, plus Custom) showing an auto-notification indicator dot for providers supported by the Android Notification Listener, dedicated rows for `Credit Card`, `PayLater` (GoPay Later, Kredivo, SPayLater), `Wallet Group`, and direct shortcuts to log investment assets.
- **Edit Wallet & Card Appearance customization:** tabbed Edit Wallet sheet (`General` and `Appearance`) featuring a live ISO/IEC 7810 ID-1 card preview (`1.586:1` ratio), local-only card background photo upload with pan/zoom crop (minimum `632 x 398 px`, saved locally at `1260 x 794 px`), local-only square logo upload (minimum `128 x 128 px`, recommended `256 x 256 px`, or built-in icon/emoji fallback), card color swatches, text color mode (`Auto` contrast-computed with subtle readability scrim, `Light`, or `Dark`), independent toggles for `Show name on card` and `Show logo on card`, plus wallet archive/delete. Uploaded card images and custom logos stay strictly on-device (never uploaded to cloud storage); color, text mode, visibility toggles, and icon keys sync across devices.
- **Wallet Groups & Recorded Balance Breakdown:** users can organize wallets into custom `Wallet Groups` (plus an automatic collapsible `E-Money Cards` stack) and toggle `include_in_total_balance` per wallet (defaults to `true` for `cash`, `bank`, `e_wallet`, `e_money` and `false` for `credit_card`, `paylater`) with a clear `Recorded Balance Breakdown` sheet explaining which wallets make up the displayed total.
- **Credit card & PayLater fields:** credit limit, statement closing date, payment due date, and installment tracker (splits purchase across N monthly billing cycles).
- **Investment assets (100% open source, no Pro paywall):** `gold` (grams, including Antam spot reference), `silver` (grams), `stock` (equities), `etf`, `mutual_fund`, `bond` (SBN/ORI/corporate bonds), `crypto`, and `forex` holdings with unit quantity, average buy price, current market price, unrealized P&L, and inclusion in total Net Worth.
- **Multi-currency & Home FX Ticker:** default currency `IDR`, supporting foreign currencies (`USD`, `SGD`, `MYR`, `JPY`, `EUR`, `AUD`, `KRW`, `CNY`, etc.). Exchange rates and asset prices support **both** scheduled free-API refresh and manual user overrides, plus an optional compact FX ticker strip in the Home header powered by cached `market_rates` (toggleable in Settings).

### 5.3 Android Notification Capture, Share Intent, and NFC E-Money Scanner

- **Supported built-in Indonesian providers:** BCA (myBCA / BCA mobile), Mandiri (Livin'), BRI (BRImo), BNI (Wondr / BNI Mobile), BSI (BYOND / BSI Mobile), Bank Jago, SeaBank, Blu by BCA Digital, GoPay, OVO, DANA, ShopeePay, LinkAja.
- **Custom parser builder:** users can add any custom app package name and regex/keyword template to capture additional banks, regional banks, or SMS/notification alerts.
- **Two capture modes (toggleable in Settings, with master ON/OFF switch):**
  1. **Auto-Save Immediately:** parsed notifications save directly as transactions, update wallet balances, and show an `"Auto"` badge with a 1-tap **Undo / Edit** action.
  2. **Draft Confirmation Queue:** parsed notifications land in a pending queue on the Home screen for 1-tap Approve, Edit, or Dismiss.
- **Local-only notification processing:** raw Android notifications are parsed strictly on-device and never transmitted to external servers unless the user explicitly sends a draft to Kira AI.
- **Android Share Intent:** users can share transfer proof or QRIS payment screenshots from WhatsApp or Gallery directly into Kirafin for automatic OCR/AI extraction and duplicate detection.
- **Android NFC E-Money Scanner:** reads Indonesian contactless smartcards locally via Android NFC (`IsoDep` / `NfcF` FeliCa) without internet: **Mandiri e-money, BCA Flazz (Gen 1/2), BNI TapCash, BRI BRIZZI, JakCard, MegaCash, and KMT Commuter**. Extracts card UID hash, masked last 4 digits, current chip balance, and readable chip transaction history entries. Displays a **Scan Result Preview Sheet** showing the updated chip balance and deduplicated unread history rows (or an automatic balance-difference transaction fallback when a card chip locks history reads) with 1-tap `Save & Sync` (or `Add E-Money Card` for unregistered cards). Respects ADR-05: `child` members can only scan and sync `e_money` wallets explicitly assigned to them by an admin.

### 5.4 Flexible Budgeting, OS Due-Date Reminders, and Cash Planning

- **50/30/20 framework:** maps categories into `Needs` (50%), `Wants` (30%), and `Savings/Debt` (20%) with customizable percentages.
- **Custom category budgets:** per-category monthly/cycle spending caps with threshold warnings (default 80% warning, 100% exceeded).
- **Custom payday cycle:** budget periods start on any configured day (for example the 25th of each month, with weekend shift handling).
- **Daily Safe-to-Spend:** computes `(Remaining Spendable Budget - Upcoming Unpaid Fixed Bills) / Remaining Days in Cycle` to show a single actionable daily allowance.
- **Cashflow Forecasting:** projects daily workspace balance from today through the next payday using current liquid balance, scheduled recurring income/bills, active installments, and trailing daily variable spend average; highlights projected deficit dates before they occur.
- **Subscription & Bill Tracker:** central list of recurring fixed obligations (WiFi, electricity, rent/KPR, streaming, PayLater, credit card minimums), total monthly fixed cost, price-increase detection, and H-3 / H-1 reminders.
- **OS Scheduled Reminder Notifications:** guided notification opt-in bottom sheet (`Allow Notifications` / `Not Now`) plus per-category Settings toggles scheduling native local notifications via `expo-notifications` for:
  1. **Recurring bills & installments (H-1):** alerts one day before due date.
  2. **Budget threshold (80%):** alerts once per cycle when a category budget reaches 80% utilization.
  3. **Credit card & PayLater statements (H-3):** alerts three days before `due_day` to prevent late fees.
  Lockscreen notification text hides exact currency amounts by default (configurable via an opt-in Settings toggle) and follows the user's selected locale (`id`/`en`) and Kira tone persona.
- **Smart Auto-Categorization Rules:** user-defined keyword/merchant rules (for example `"GRAB"` -> Transport, `"PLN"` -> Utilities) plus local frequency learning from manual category edits.

### 5.5 Financial Analytics, Leaks, Goals, and Zakat/Tax Pockets

- **Reports:** monthly cashflow summary, 6-month income-vs-expense trend, category breakdown, weekday-vs-weekend comparison, and interactive financial calendar.
- **Financial Health Score (0 to 100):** transparent deterministic formula combining Savings Rate (30 pts), Budget Adherence (25 pts), Emergency Fund Coverage (25 pts), and Debt-to-Income Ratio (20 pts), showing exact score breakdowns rather than black-box grades.
- **Latte Factor & Anomaly Detector:** aggregates small high-frequency leaks (transfer admin fees, delivery fees, daily coffee, late-night impulse spends) and flags category spikes exceeding 1.5x the 3-month rolling average.
- **Dynamic Emergency Fund Calculator:** computes recommended target automatically from actual trailing 3-month essential (`Needs`) spending multiplied by user-selected coverage (3x, 6x, or 12x months).
- **Optional Allocation Pockets (Zakat / Charity / Tax):** configurable percentage rules (for example 2.5% Zakat, 5% charity, or 10% freelance tax) that prompt or auto-allocate portions whenever `income` transactions are recorded.
- **Savings Goals:** milestone targets (emergency fund, vacation, home down payment) linked to wallets or virtual allocations with progress projections.
- **Debts & Receivables:** track money owed and money lent, partial repayments, due dates, and links back to split bills.
- **Gamification (toggleable in Settings):** daily logging streak counter and Net Worth progression tiers (Beginner through Master) that users can disable cleanly if they prefer a purely utilitarian interface.

### 5.6 Custom AI Assistant (Kira) and Local Fallbacks

- **Protocol:** OpenAI-compatible HTTP API (`/chat/completions` and `/models`). Works with OpenAI, OpenRouter, Groq, DeepSeek, Together, Mistral, xAI, Ollama, LM Studio, vLLM, and compatible gateways.
- **Admin-managed configuration:** workspace admin enters `Base URL`, `API Key`, and selects **one primary model** via either the **"Fetch Models"** button (`GET /models`) or manual model ID entry. API keys are stored encrypted in Supabase and accessed exclusively through a Supabase Edge Function proxy.
- **AI capabilities:**
  - Conversational Q&A grounded in real workspace metrics (via structured context/tool outputs, never hallucinating balances).
  - Multi-item natural language transaction extraction (text or voice).
  - Smart receipt parsing (sending either image payload when the model supports vision, OR extracted text from local on-device OCR when using a text-only model).
  - Monthly spending review and savings simulations.
- **Mandatory local fallbacks (zero-AI / offline mode):**
  - Receipt scanning runs on-device OCR (**Google ML Kit Text Recognition** on Android/iOS, Tesseract.js on Web) + deterministic Indonesian/English receipt parser when offline or when no AI key is configured.
  - Voice logging runs native OS Speech-to-Text + local regex/NLP parser for standard Indonesian/English phrases (for example `"makan siang 45 ribu pakai GoPay"`).
- **AI Privacy Mode (toggleable in Settings):** when enabled, strips bank names, person names, and raw transaction notes before sending aggregated numbers and categories to the configured external AI endpoint. Users always confirm AI-drafted transactions before saving.

### 5.7 Import, Export, and Widgets

- **Import:** CSV, Excel (`.xlsx`), Indonesian bank PDF e-statements (parsed into previewable rows with duplicate hashing), and shared transfer/QRIS screenshots.
- **Export:** CSV, Excel (`.xlsx`), formatted printable PDF monthly statement, and structured JSON snapshot.
- **Android Home Screen Widget:** displays masked/unmasked daily Safe-to-Spend limit, remaining cycle days, and 1-tap shortcuts to Manual Keypad, Voice Input, and Receipt Scan.

### 5.8 Localization, Personas, and Security

- **Bilingual (`id` / `en`):** auto-detects device locale on first launch with manual override in Settings.
- **Five tone personas:** `silly`, `professional`, `formal_brief`, `casual_friendly`, and `toxic` (blunt, humorous financial roasting strictly without hate speech or ethnic/religious/racial slurs). Applies to all interactive UI copy and Kira AI responses.
- **Authentication & App Lock:** Supabase Email/Password + Google Sign-In; mandatory local 6-digit PIN + Biometric unlock (Fingerprint/Face) on mobile.

## 6. Non-Goals (Explicitly Out of Scope)

- **Business / UMKM accounting:** double-entry general ledgers, inventory/HPP tracking, customer invoicing, and tax filings are out of scope.
- **Direct Open Banking credential scraping:** Kirafin never asks for internet banking passwords, PINs, or OTPs.
- **Hidden/decoy vault wallets:** intentionally excluded per product decision.
- **Audit logs:** intentionally excluded per product decision.
- **Automated Google Drive cloud backups and automated account-deletion pipelines:** excluded for v1; users retain manual multi-format export control.
- **Monetization walls or ad SDKs:** Kirafin is 100% MIT open source with no tracking ads.

## 7. Brand and Open-Source Note

The project name **Kirafin** and AI assistant name **Kira** were selected specifically to avoid conflict with existing commercial Indonesian finance trademarks. All branding assets, copy, and packages use the `kirafin` / `@kirafin/*` namespace.
