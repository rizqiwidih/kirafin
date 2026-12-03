# UI Specification: Kirafin

This document defines the navigation shell, screen layouts, interactive controls, role-based visibility, and mandatory empty/loading/error states for both `apps/mobile` and `apps/web`.

## 1. Navigation Architecture

### 1.1 Mobile App (`apps/mobile`)

Fixed Bottom Navigation Bar (`64px` height + safe-area inset; every scrollable screen reserves bottom padding so content is never obscured) with **4 tabs + 1 central Quick-Add FAB**:

| Position   | Label            | Destination                                                           | Role Visibility                                 |
| ---------- | ---------------- | --------------------------------------------------------------------- | ----------------------------------------------- |
| Tab 1      | **Home**         | Dashboard overview, Safe-to-Spend, drafts, recent activity            | All roles                                       |
| Tab 2      | **Transactions** | Full searchable/filterable ledger, transfers, splits, reconcile       | All roles (`child`: assigned wallets only)      |
| Center FAB | **`+` Add**      | Opens Quick-Add Sheet (Keypad / Voice / Scan / Transfer / Split Bill) | Hidden for `viewer`                             |
| Tab 3      | **Budget**       | 50/30/20 split, category caps, forecast, bills, reports entry         | All roles (`child`: read-only assigned summary) |
| Tab 4      | **Wallets**      | Wallets, credit cards, investments, goals, debts, pockets             | All roles (`child`: assigned wallets only)      |

**Top Header (Persistent on Primary Tabs):**

- Left: **Profile Initials Avatar** (`#7A9A1E` circle displaying nickname initials; taps open Settings Hub) + **Workspace Switcher Pill** (shows active workspace name; opens Workspace Switcher & Family Admin sheet).
- Right: Conditional **Pending Sync Count**, pill-shaped **+ Tambah** button (Acid Lime `#C8F71F`, hidden for `viewer`), and **Settings button** (centralizes Account, PIN Lock, Theme, Reminders, Language & Tone, Notification Rules, Kira AI, Import/Export, and Android **Cek Pembaruan**).

### 1.2 Web Companion (`apps/web`)

- **Desktop (`> 1024px`):** Collapsible left navigation sidebar (`240px` expanded, `72px` icon-only with `aria-expanded` toggle and accessible `aria-label` on every item).
  - Top of sidebar: **Workspace Switcher** + primary **Log Transaction** button (hidden for `viewer`).
  - Group _Money_: `Home`, `Transactions`, `Wallets & Assets`, `Budget & Forecast`.
  - Group _Planning_: `Reports & Score`, `Goals & Emergency Fund`, `Debts & Split Bills`, `Bills & Subscriptions`, `Allocation Pockets`.
  - Group _Tools_: `Kira AI`, `Import & Export`, `Members & Roles`, `Settings`.
- **Mobile Web (`< 640px`):** Matches mobile bottom nav pattern plus labeled `"Menu"` button opening a focus-trapped slide-over drawer for secondary sections.

---

## 2. Screen-by-Screen Specifications

### 2.1 Auth & App Lock (`(auth)/login`, `(auth)/register`, `(auth)/pin-lock`)

- **Login / Register:** Email + Password form with visible `<label>` elements, inline validation errors, and **Continue with Google** button.
- **PIN & Biometric Gate (Mobile):**
  - Displays Kirafin wordmark, 6 circular PIN dots, large 3x4 numeric pad (`>= 56px` circular keys), and Biometric button (when enrolled on device).
  - Wrong PIN shakes dots gently (skipped under reduced motion), decrements remaining attempts, and shows lockout timer after 5 failures with a **"Sign in again to reset PIN"** recovery button.
  - Mandatory setup screen runs right after first sign-in on mobile.

### 2.2 Home Dashboard (`(tabs)/index`)

**Primary job:** Answer _"How much is safe to spend today, and did anything need my attention?"_ in under 2 seconds.

1. **Optional FX Ticker Strip (Home Header, Toggleable in Settings):**
   - Compact single-line scrolling or horizontally scrollable strip displaying cached FX pairs (`USD/IDR`, `JPY/IDR`, `AUD/IDR`, `KRW/IDR`, `CNY/IDR`, `SGD/IDR`) sourced from local `market_rates` cache with zero extra API calls. Hidden when `fxTickerEnabled = false` or no cached FX rates exist yet.
2. **Net Balance & Safe-to-Spend Hero Card:**
   - Top row: Total Recorded Balance using **Nested Currency Typography** (`Rp` prefix and bold major integer digits with smaller muted `.xxx` trailing digits; default masked `••••••` with accessible Eye toggle) + subtle link `"Rincian saldo tercatat"` opening a sheet listing every wallet and its `include_in_total_balance` toggle.
   - Main highlight: **Daily Safe-to-Spend** figure (masked when balance is hidden) + `"X hari tersisa"` caption + cycle spend progress bar.
   - Quick action row (4 concise pill actions, hidden for `viewer`): `Catat`, `Suara`, `Scan`, `Tanya Kira`.
   - Below hero card: compact 2-card shortcut row (`Laporan & Skor`, `Target & Aset`). All configuration items live in **Settings Hub (`settings/index.tsx`)**.
3. **Guided Due-Date Notification Opt-In Sheet (Mobile, First Eligible Trigger):**
   - Shown once when the user first creates a recurring bill, budget, credit card, or PayLater wallet without OS notification permission granted (dismissible via `"Not now"`):
     - Explains the 3 actionable reminders: **Recurring bills tomorrow (H-1)**, **Budget nearing limit (80%)**, and **Credit card / PayLater due in 3 days (H-3)**.
     - Primary button `Allow Notifications` requests Android/iOS OS permission and schedules active reminders; secondary link `Not Now` defers cleanly without nagging. Every reminder type plus `"Show amounts on lockscreen"` (default OFF) is independently configurable under `Settings -> Reminders`.
4. **Pending Notification Drafts Card (Conditional, Android):**
   - Renders ONLY when `pendingDraftCount > 0`. Lists top 2 parsed bank/e-wallet notifications with 1-tap `Confirm`, `Edit`, and `Dismiss` buttons plus `"Review all (N)"`.
5. **Transfer Match Suggestion Strip (Conditional):**
   - Renders ONLY when the local transfer matcher detects an unmerged outflow/inflow pair between two workspace wallets within 15 minutes (`"Merge Rp500.000 BCA -> GoPay as Transfer?"`).
6. **Attention Strip (Real Data Only):**
   - Shows upcoming bills due within 3 days, any category >= 80% budget, or active logging streak badge (hidden if gamification is disabled in Settings). Never shows invented metrics.
7. **Recent Transactions (Latest 5):**
   - Each row shows category icon, merchant/note, wallet name, `"Auto"` badge if auto-logged from Android notification (with 1-tap Edit/Undo within 24h), and signed tabular amount.

- **Empty state:** _"No transactions in this cycle yet. Tap + to record your first expense or income."_ with primary button `Add Transaction`.
- **Loading state:** Proportional card and 5-row skeleton announcing `"Loading workspace summary"`.
- **Error state:** Non-blocking local banner if cloud sync failed (_"Offline mode: showing local data. Retry sync"_ button).

### 2.3 Quick-Add Sheet (`quick-add/keypad`, `voice`, `scan`, `split-bill`)

- **Mode Switcher Segmented Control:** `Expense` | `Income` | `Transfer` | `Split Bill`.
- **Amount Display + Built-in Calculator Keypad:** supports `7 8 9 ÷`, `4 5 6 ×`, `1 2 3 -`, `000 0 = +` and live evaluated preview.
- **Fast Pickers:** Wallet pill selector (scoped to assigned wallets for `child`), 4 most-used Category quick chips + `"All categories"` drawer, Date/Time picker (defaults to now), Merchant/Note input, **Split Categories** toggle (adds rows summing to total), and **Auto-Allocate Pockets** preview chip when recording `Income`.
- **Voice Tab (`quick-add/voice`):** large hold/tap microphone button with live OS Speech-to-Text transcript, live parsed draft preview (via local parser when offline/no AI, or Kira multi-item parser when online + AI enabled), and `Confirm & Save` button.
- **Receipt Scan Tab (`quick-add/scan`):** camera viewfinder + Gallery picker + Android Share Intent entry. Always runs local ML Kit OCR first; shows editable draft fields (Merchant, Grand Total, Fee, Date, optional Category Splits) plus subtle indicator noting whether **Local OCR**, **Kira OCR-Text**, or **Kira Vision** produced the draft.
- **Split Bill Tab (`quick-add/split-bill`):** total bill amount, wallet paid from, participant list (add names), split mode (`Equal` | `Exact` | `Percentage`), preview showing `"Your expense: RpX"` and `"Receivables created: N people"`, then saves expense + linked receivables atomically.

### 2.4 Transactions Ledger (`(tabs)/transactions`)

- **Top Controls:** Search input (merchant/note), horizontal filter chips (`All`, `Expense`, `Income`, `Transfer`, `Auto`), Date/Cycle picker, Wallet filter, Category filter.
- **Grouped Daily List (Mobile) / Scannable Table (Web):** grouped by date with daily net subtotal. Columns on desktop web prioritize deciding fields: `Date`, `Merchant / Note`, `Category`, `Wallet`, `Amount`, `Actions` (Edit, Duplicate, Delete).
- **Transaction Detail / Edit Modal:** full editing, convert single item to Split Transaction, or mark as Recurring.
- **Empty state (first run vs filtered):** distinct copy for _"No transactions recorded yet"_ vs _"No transactions match these filters"_ with `Reset Filters` button.

### 2.5 Wallets, Card Appearance, NFC E-Money, Investments & Quick Reconcile (`(tabs)/wallets`, `wallets/*`)

- **Wallet Groups & E-Money Stack:** renders custom user `Wallet Groups`, standard buckets (`Cash & Bank`, `E-Wallets`, `Credit Cards & PayLater` showing used vs limit bar + next due date + active installments), a dedicated collapsible **`E-Money Cards` card stack** (showing card count, combined masked/unmasked balance, and 1-tap `Scan E-Money` button on Android), and `Investments & Net Worth Assets`.
- **2-Step Preset Add-Wallet Sheet (`wallets/add`, `admin` / `co_admin`):**
  - Step 1: 3-column preset grid for popular Indonesian banks & e-wallets (BCA, Mandiri, BRI, BNI, BSI, Jago, SeaBank, Blu, GoPay, OVO, DANA, ShopeePay, LinkAja, plus `Other`) where auto-capture-supported providers show a subtle green dot with caption `"Transactions can be auto-logged from notifications"`.
  - Below grid (`Other types`): rows for `Credit Card` (limit, statement, installments), `PayLater` (GoPay Later, Kredivo, SPayLater), `E-Money Card` (NFC scan or manual), and `Wallet Group` (combine multiple wallets).
  - Bottom section (`Not a wallet? Track in Assets`): shortcuts to `Crypto, Stocks & ETFs` (live API price updates) and `Gold, Silver, Mutual Funds & Bonds` (included in Net Worth), all 100% free with zero paywall badges.
  - Step 2: wallet name, opening balance, currency, group assignment, `include_in_total_balance` toggle, and card/PayLater billing fields.
- **Edit Wallet Sheet (`wallets/edit`, `admin` / `co_admin`):**
  - Segmented tab bar: **`General`** (name, type, currency, group, credit limit / statement day / due day, `include_in_total_balance` toggle, archive) and **`Appearance`**.
  - **`Appearance` tab:**
    - Live card preview in ISO bank-card aspect ratio (`1.586 : 1`) displaying wallet logo, name, wallet type badge, masked/unmasked balance, and quick `+ Log` pill.
    - **Card Image (local-only):** upload & pan/zoom crop picker locked to `1.586 : 1` (minimum `632 x 398 px`, saved locally at `1260 x 794 px`, with `Remove image` option). Helper text clarifies the photo stays on this device only.
    - **Logo (local-only):** upload square logo (minimum `128 x 128 px`, recommended `256 x 256 px`) or select built-in bank/category icon fallback.
    - **Card Color:** curated WCAG-tested swatch palette (synced across devices).
    - **Text Color:** 3-way segmented control `Auto` | `Light` | `Dark`. `Auto` computes relative luminance from the active card color or local cropped photo and applies a subtle dark/light scrim when needed so balance text passes WCAG AA (`>= 4.5:1`), showing a live hint (e.g., `"Auto selects highest contrast (currently: Light)"`).
    - **Visibility Toggles:** `Show name on card` (helper: `"Name and logo still appear in lists and transactions"`) and `Show logo on card`.
    - Footer actions: destructive `Delete` button (with confirmation) and primary `Save` button.
- **NFC Scan E-Money Bottom Sheet (`wallets/scan-emoney`, Android):**
  - White `#FFFFFF` `@gorhom/bottom-sheet` displaying an SVG phone + card illustration with subtle pulse animation and instruction `"Tempelkan kartu di bagian belakang HP, dekat kamera, lalu tahan 2 detik"`.
  - Supports **Mandiri e-money, BCA Flazz (Gen 1 & Gen 2), BNI TapCash, BRI BRIZZI, JakCard, MegaCash, and KMT Commuter**.
  - Replaces raw `"Unrecognized"` errors with distinct actionable states: NFC disabled (`"Buka Pengaturan NFC"` shortcut), NFC unsupported on device (manual balance update fallback), premature disconnect (`ERR_TAG_LOST`: `"Kartu terlepas terlalu cepat, tempel dan tahan kembali"` + `"Coba Lagi"`), unsupported card (`ERR_UNSUPPORTED_CARD`), reading spinner, and **Scan Result Preview** with 1-tap `Simpan & Sinkronkan` (or `Tambah Kartu e-money`).
- **Quick Reconcile Action (per wallet, `admin` / `co_admin`):** button `Adjust Balance` opens modal asking _"What is the actual balance right now?"_, computes delta live (`+Rp12.500` or `-Rp12.500`), and saves an explicit `adjustment` transaction.
- **Investments Detail:** list holdings (`Gold`, `Silver`, `Stocks`, `ETFs`, `Mutual Funds`, `Bonds`, `Crypto`, `Forex`) showing quantity, avg buy price, current price (tagged `Live API` or `Manual Override`), and unrealized P&L (`+` / `-` sign + percentage), aggregated into workspace Net Worth. Includes 1-tap `Refresh Rates` and `Set Manual Price` actions.
- **`child` Role View:** displays ONLY wallets (including assigned `e_money` cards) assigned to that child, hides unassigned wallet groups and household totals, disables Add/Edit/Delete Wallet and new-card NFC registration, and allows NFC scanning strictly on already-assigned `e_money` cards.

### 2.6 Budget, Forecast & Bills (`(tabs)/budget`)

- **Cycle Header:** active payday range (e.g. `25 Nov - 24 Dec`) with previous/next cycle arrows.
- **50/30/20 Overview Card:** three horizontal bars (`Needs`, `Wants`, `Savings`) comparing actual vs target percentages with exact currency amounts.
- **Category Budgets List:** per-category spend bar with color + text status (`On track`, `82% Warning`, `Over budget`).
- **Sub-sections (Tabs or Cards linking cleanly):**
  - **Cashflow Forecast (`reports/forecast`):** line chart titled with the exact question it answers: _"Projected balance through next payday (24 Dec)"_, marking scheduled bill drops and any projected deficit date with warning callout.
  - **Subscriptions & Bills (`planning/bills`):** total monthly fixed cost header, upcoming list sorted by due date, price-increase badge when `amount_minor > previous_amount_minor`, and `Mark Paid` 1-tap action.

### 2.7 Reports, Analytics & Planning Hub (`reports/*`, `planning/*`)

- **Monthly Cashflow & 6-Month Trend:** bar/line chart titled _"Monthly income vs expenses (last 6 cycles)"_ with >= 3:1 series contrast, category breakdown list, and weekday-vs-weekend spend comparison.
- **Financial Calendar (`reports/calendar`):** month grid displaying daily inflow/outflow totals (masked when balance privacy is active) and tapping a day filters transactions below.
- **Financial Health Score (`reports/health-score`):** 0 to 100 gauge showing exact breakdown across Savings Rate (30), Budget Adherence (25), Emergency Fund Coverage (25), and Debt-to-Income (20), plus **Latte Factor** leak summary (admin fees, delivery fees, frequent small spends) and category spike anomalies.
- **Goals & Dynamic Emergency Fund (`planning/goals`):** goal progress cards plus the **Emergency Fund Card** displaying recommended target derived from trailing 3-month actual `Needs` average (x3 / x6 / x12 selector).
- **Debts & Receivables (`planning/debts`):** split tabs `Owed by Me` vs `Owed to Me`, linked Split Bill reference, partial repayment button, and due-date indicators.
- **Allocation Pockets (`planning/pockets`):** Zakat (2.5% default), Charity, Tax, or custom percentage pockets with accumulated reserve totals and `Disburse` button.

### 2.8 Workspace Switcher, Family Members & Invites (`workspace/*`)

- **Workspace Switcher:** lists all workspaces the user belongs to (`Personal`, `Couple`, `Family`) with role badge and `+ Create Workspace` button.
- **Members Screen (Admin):** list members, change roles (`co_admin`, `child`, `viewer`), and for `child` members open **Assigned Wallets Checklist** controlling which wallets they can access.
- **Invite Screen (Admin):** pick role (and pre-assign wallets if `child`), select expiration, then display:
  1. Copyable **Invite Code** (`KRF-XXXXXX`)
  2. Copyable **Shareable Link** (`https://.../join/KRF-XXXXXX`)
  3. Scannable **QR Code**
  4. Active invites list with `Revoke` button.
- **Join Screen (`workspace/join` & `/join/[code]`):** enter code or scan QR -> preview workspace name & role -> `Join Workspace`.

### 2.9 Kira AI Chat & Admin Custom AI Provider Settings (`ai/chat`, `ai/settings`)

- **Kira Chat (`ai/chat`):**
  - Displays current active persona badge (e.g. `Toxic` / `Professional`) and Privacy Mode indicator (`Privacy ON` / `Privacy OFF`).
  - Starter prompt chips tied to real workspace actions (`"Where did I overspend this cycle?"`, `"Review my Latte Factor leaks"`, `"Simulate saving Rp500.000/month"`).
  - When Kira returns a `kirafin_draft` block, renders an inline editable Draft Card with `Save Transaction` and `Discard` buttons.
  - **Empty/Unconfigured State:** if AI is disabled or not configured by the admin, clearly states: _"Kira AI is not configured for this workspace. Core tracking works normally; workspace admins can connect any OpenAI-compatible provider in AI Settings."_ (shows `Configure AI` button for `admin` only).
- **Admin Custom AI Settings (`ai/settings`, Admin Only):**
  - Toggle: **Enable Kira AI for Workspace**.
  - Field: **Custom Base URL** (placeholder: `https://openrouter.ai/api/v1`) + quick-fill preset chips (`OpenAI`, `OpenRouter`, `Groq`, `DeepSeek`, `Gemini OpenAI-Compat`, `Local Ollama`).
  - Field: **API Key** (password input; when already saved displays `••••••••••••9f2a` with note _"Encrypted in Supabase, never visible to members"_).
  - Row: **Fetch Available Models** button (calls `ai-models`, shows loading spinner + count of loaded models) + searchable Model Dropdown + **Manual Model ID** text input fallback.
  - Toggle: **AI Privacy Mode** (strips account names, notes, and raw images before external calls; explains OCR-text fallback clearly).
  - Actions: `Test & Save Configuration`, `Remove AI Key`.

### 2.10 Android Notification Rules, Import/Export & Settings

- **Notification Rules (`notifications/rules`, Android only):**
  - Master toggle: **Auto-Read Bank & E-Wallet Notifications** (guides user to Android Notification Access settings if not granted).
  - Capture Mode radio: `Auto-Save Immediately (with Undo badge)` vs `Send to Draft Queue`.
  - Built-in Indonesian bank/e-wallet toggles (BCA, Mandiri, BRI, BNI, BSI, Jago, SeaBank, Blu, GoPay, OVO, DANA, ShopeePay, LinkAja) mapped to workspace wallets.
  - **Add Custom Parser Rule** form: App package name, Provider label, Transaction type, Amount regex, Merchant regex, Include/Exclude keywords, plus live **Test Notification Text** box so users verify their regex immediately!
- **Import / Export (`import-export`):**
  - Import tab: upload CSV, `.xlsx`, Bank PDF e-statement, or Transfer Screenshot -> column/row preview table with duplicate checkmarks -> `Import Selected Rows`.
  - Export tab: select date range & wallets -> download `CSV`, `Excel (.xlsx)`, `Printable PDF Report`, or `JSON Snapshot`.
- **Settings (`settings/*`):**
  - **Appearance:** Theme (`System`, `Dark`, `Light`), Gamification toggle (`On` / `Off`), Home FX Ticker toggle (`On` / `Off`, default `On`).
  - **Reminders (`settings/reminders`):** Master OS Notification permission status, per-type switches (`Recurring bills H-1`, `Budget 80% warning`, `Credit card & PayLater due H-3`), and lockscreen privacy switch (`Show currency amounts in notifications`, default `Off`).
  - **Language & Voice:** Language (`Follow Device`, `Bahasa Indonesia`, `English`), Tone Persona selector (`Silly`, `Professional`, `Formal Brief`, `Casual Friendly`, `Toxic`) with live sample preview card showing how greetings and alerts sound in that persona.
  - **Security (Mobile):** Change 6-digit PIN, toggle Biometric Unlock, Auto-lock timeout (`Immediate`, `30s`, `60s`, `5m`).
  - **Workspace Preferences (Admin):** Payday day & weekend shift, 50/30/20 percentages, Base currency, Emergency fund target months (3/6/9/12).

### 2.11 Android Home Screen Widget (`apps/mobile/src/widget/`)

- Compact `4x2` resizable Android widget matching system Light/Dark palette:
  - Top: Active workspace name + Masked/Unmasked **Daily Safe-to-Spend** (respects privacy toggle button directly on widget).
  - Bottom action bar (3 targets >= 44dp): `Add`, `Voice`, `Scan` launching directly into Quick-Add deep links.
