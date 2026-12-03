# User Flows: Kirafin

This document maps Kirafin's critical end-to-end user journeys, branching logic, offline behavior, and error recovery paths.

## 1. First-Run Onboarding & App Lock Setup

```mermaid
flowchart TD
    A["Launch Kirafin (Hold Splash Until Hydration + PIN Check)"] --> OB{"hasCompletedOnboarding?"}
    OB -->|No| C1["Welcome Carousel (3-4 Slides, Dark Canvas #0E110E)"]
    C1 --> C2["Nickname & Quick First Wallet Setup (Skippable)"]
    C2 --> C3["Optional Cloud Sign-In & 6-Digit PIN Setup"]
    C3 --> C4["Contextual Notification Permission Bottom Sheet"]
    C4 --> M["Home Dashboard (Balance Masked by Default)"]
    OB -->|Yes| E{"Mobile PIN Configured & Locked?"}
    E -->|Yes| J["Unlock with PIN or Biometrics"]
    J --> M
    E -->|No| M
```

**In-App Android Auto-Update Flow:**
On Android startup (`Platform.OS === 'android'`), `updateService` silently checks `GET /repos/${OWNER}/${REPO}/releases/latest` (and users can manually trigger **"Cek Pembaruan"** in Settings Hub). When a newer semantic version with a `.apk` asset exists, a white Bottom Sheet (`#FFFFFF`) displays release notes, an Acid Lime progress bar (`0-100%`), and `"Update Sekarang"` to download via `FileSystem.createDownloadResumable` and launch Android's package installer via `IntentLauncher`.

**Recovery Path (Forgot PIN):**
After 5 failed PIN attempts, Kirafin enforces progressive lockout (30s, 2m, 10m) and displays `"Sign in again to reset PIN"`. Re-authenticating with Supabase Email/Password or Google clears the old PIN hash from `expo-secure-store` and launches PIN creation without losing synced workspace data.

---

## 2. Sub-5-Second Transaction Logging & Transfer Auto-Detection

1. User taps central `+` FAB (or Android Home Widget `Add` button).
2. Keypad opens focused on amount (`0`). Last wallet and 4 most-recent category chips are pre-selected.
3. User types `45000` (or `25000 + 20000 =`), taps category chip `Food & Drink`, taps `Save`.
4. Kirafin writes transaction + outbox entry to local SQLite/Dexie synchronously (< 20 ms), updates wallet balance, updates widget snapshot, and dismisses the sheet.
5. **Internal transfer auto-match check:** local matcher checks whether another wallet in the same workspace has an opposite-direction transaction within `±15 minutes` matching `amount_minor` (or `amount_minor + known transfer fee` such as Rp2.500 BI-FAST / Rp6.500 interbank). If matched, Home displays a 1-tap `"Merge as Transfer"` banner; accepting converts the pair into one linked `transfer` record so expense/income totals stay clean.

---

## 3. Android Bank & E-Wallet Notification Capture Flow

```mermaid
flowchart TD
    N["Incoming Android Notification"] --> F{"Auto-Notif Enabled & Package in Active Rules?"}
    F -->|No| DROP["Discard Immediately in Memory"]
    F -->|Yes| PARSE["Run Local Regex & Keyword Rule"]
    PARSE --> VALID{"Valid Amount Extracted?"}
    VALID -->|No| DROP
    VALID -->|Yes| DEDUPE{"dedupe_hash Already Exists?"}
    DEDUPE -->|Yes| DROP
    DEDUPE -->|No| MODE{"Capture Mode Setting?"}
    MODE -->|auto_save| SAVE["Insert Transaction (source=notification_auto) + Update Balance + Post Local Undo Notification"]
    MODE -->|draft_queue| QUEUE["Insert into Local notification_drafts -> Show Home Queue Banner"]
    QUEUE --> USER["User Taps Confirm / Edit / Dismiss"]
    USER -->|Confirm| PROMOTE["Insert Transaction (source=notification_draft) + Purge Raw Draft"]
    USER -->|Dismiss| PURGE["Purge Raw Draft"]
```

- **Custom Bank Setup Flow:** User opens `Settings -> Notification Rules -> Add Custom Rule`, selects installed app package (or enters package ID), pastes a real sample notification into the **Test Box**, defines Amount & Merchant regex or preset templates, verifies live green match preview, maps target wallet, and saves.

---

## 4. Receipt Scan & WhatsApp Share Intent Hybrid Flow

1. User triggers Scan from Quick-Add, Home Widget, or shares a transfer/QRIS screenshot from WhatsApp/Gallery (`ACTION_SEND`).
2. **Step 1 (Always Local):** On-device ML Kit OCR (mobile) or Tesseract.js (web) extracts text lines locally in under 1 second.
3. **Step 2 (Decision):**
   - If **Offline** or **AI Disabled / Unconfigured**: local deterministic receipt/transfer parser extracts total, fee, date, and merchant -> opens Editable Draft Sheet tagged `Local OCR`.
   - If **Online + AI Enabled + Privacy Mode ON**: PII redactor strips account numbers, phone numbers, and personal names from OCR text -> sends sanitized text to `ai-proxy` -> opens Editable Draft Sheet tagged `Kira OCR-Text`.
   - If **Online + AI Enabled + Privacy Mode OFF**: sends compressed image + OCR text fallback to `ai-proxy`. If the configured custom model is text-only and rejects image payloads, `ai-proxy` transparently retries using the local OCR text -> opens Editable Draft Sheet tagged `Kira Vision` or `Kira OCR-Text`.
4. **Duplicate Check:** Computes `dedupe_hash` from `(amount, date, merchant/reference)`. If a match already exists, displays warning banner `"Possible duplicate of transaction on 3 Dec"` before saving.
5. User confirms or edits (including splitting items across categories) and saves.

---

## 5. Couple & Family Workspace Onboarding + Child Wallet Isolation

1. Admin switches to or creates a `Couple` or `Family` workspace.
2. Admin opens `Workspace -> Invite Member`, picks role:
   - If `co_admin` or `viewer`: sets expiry (default 48h) and generates Code, Deep Link, and QR Code.
   - If `child`: Admin **must select one or more specific wallets** (for example `"Uang Jajan Budi"`) before generating the invite.
3. Family member opens link, scans QR, or types code in `Join Workspace`.
4. App calls `GET /functions/v1/invite-redeem?code=...` to preview workspace name and assigned role.
5. Member taps `Join Workspace` (`POST /functions/v1/invite-redeem`), triggering initial delta sync for that workspace.
6. **Child experience:** Switching to the Family workspace displays ONLY assigned wallets, transactions on those wallets, and allowance balance. Trying to view other wallets or workspace AI settings is blocked in UI and enforced by PostgreSQL RLS.
7. **Switching workspaces:** Member taps the Workspace Switcher Pill in the top header to hop instantly between their `Personal`, `Couple`, and `Family` workspaces.

---

## 6. Admin Custom AI Provider Configuration Flow

1. Workspace `admin` navigates to `Settings -> Kira AI Provider` (menu hidden/locked for non-admins).
2. Admin enables **Kira AI**, picks a preset or types any OpenAI-compatible **Base URL** (e.g. `https://openrouter.ai/api/v1`), and pastes their **API Key**.
3. Admin taps **Fetch Available Models** (`POST /functions/v1/ai-models`):
   - If provider supports `/models`: searchable picker populates with live model IDs; admin selects one primary model.
   - If provider returns 404/405: UI displays clear hint and opens the **Manual Model ID** input field.
4. Admin configures **AI Privacy Mode** (default ON, toggleable) and taps **Save Configuration**.
5. Edge Function validates URL (SSRF check), encrypts key with AES-256-GCM, stores ciphertext + `api_key_last4`, and clears raw key from client state.
6. All eligible workspace members can immediately chat with Kira or scan receipts through `ai-proxy` without ever needing or seeing the admin's API key.

---

## 7. Split Bill to Receivable Settlement Flow

1. User logs a group dinner in `Quick-Add -> Split Bill` (`Total: Rp240.000`, paid from `BCA`, split equally among `Me`, `Andi`, `Sinta`).
2. Kirafin creates:
   - 1 `expense` transaction for `Rp80.000` (user's share) under `Food & Drink` (with full `Rp240.000` cash outflow reconciled cleanly via linked receivable offset so wallet balance drops by actual `Rp240.000` paid out while expense analytics reflect only user's `Rp80.000` real cost!).
   - 2 `receivable` records (`Andi: Rp80.000`, `Sinta: Rp80.000`) linked to `source_transaction_id`.
3. When Andi transfers back Rp80.000 (either manually or captured via bank notification), user taps `Record Repayment` on Andi's receivable, picking the receiving wallet (`BCA`).
4. Receivable marks `Settled`, wallet balance increases by `Rp80.000`, and cashflow reports avoid double-counting repayment as new salary income.

---

## 8. Offline Mutation & Reconnection Sync Flow

1. User loses internet while traveling and records 6 transactions, edits 1 budget, and reconciles Cash wallet.
2. Header shows subtle `Offline (8 pending)` status pill (using neutral icon + text, never blocking input).
3. When connectivity returns, Sync Engine wakes automatically, pushes outbox mutations in chronological order with idempotent IDs, pulls delta changes from partner/family devices, recomputes wallet balances, clears outbox, and updates pill to synced state.
4. If any outbox mutation fails validation or RLS (e.g., admin downgraded user to `viewer` while offline), Sync Engine isolates that single mutation into a `"Sync conflict needs review"` prompt without blocking other valid mutations.

---

## 9. Edit Wallet Card Appearance Flow (Local Media + Synced Metadata)

1. `admin` or `co_admin` opens a wallet card -> taps **Edit Wallet** -> switches to the **Appearance** tab.
2. Live ISO card (`1.586:1`) updates instantaneously as the user:
   - Picks a card color swatch, or uploads a card background photo cropped/zoomed to `1260 x 794 px` (stored strictly in local device storage / `wallet_local_media`).
   - Picks a built-in icon/emoji or uploads a local square logo (`256 x 256 px`).
   - Selects Text Color (`Auto`, `Light`, `Dark`); `Auto` evaluates luminance and applies a contrast scrim if needed.
   - Toggles `Show name on card` and `Show logo on card`.
3. Tapping **Save** persists local media paths to `wallet_local_media` and syncs only non-media appearance metadata (`color_token`, `icon_key`, `text_color_mode`, `show_name_on_card`, `show_logo_on_card`) to `wallets` + `sync_outbox`. Other workspace devices render cleanly using the synced color/icon fallback.

---

## 10. Android NFC E-Money Card Scan & History Sync Flow

```mermaid
flowchart TD
    A["Tap Scan E-Money on Wallets Tab"] --> B{"Android NFC Available & Enabled?"}
    B -->|Unsupported| U["Show Manual Balance Update Option"]
    B -->|Disabled| D["Prompt Open Android NFC Settings"]
    B -->|Enabled| C["Show Hold Card Behind Phone Sheet"]
    C --> R["Kotlin kirafin-nfc-emoney Reads IsoDep / FeliCa Raw Hex"]
    R --> P["@kirafin/core Decodes Issuer, Card UID Hash, Last4, Chip Balance & Chip History"]
    P --> M{"Card UID Hash Registered in Workspace?"}
    M -->|No & Admin/Co-Admin| NEW["Preview Card Info -> 1-Tap Add E-Money Wallet"]
    M -->|No & Child/Viewer| BLOCK["Inform Role Cannot Register New Wallets"]
    M -->|Yes & Allowed by Role| DIFF["Deduplicate Chip History OR Compute Balance Delta Fallback"]
    DIFF --> PREVIEW["Show Scan Result Preview Sheet (Balance + New Entries)"]
    PREVIEW --> SAVE["1-Tap Save & Sync -> Write nfc_emoney Transactions + Update last_nfc_synced_at"]
```

---

## 11. Guided OS Due-Date Reminder Scheduling Flow

1. When an eligible mobile user adds their first recurring bill, category budget, credit card, or PayLater wallet and OS notification permission is not yet granted, Kirafin presents the **Due-Date Reminders** bottom sheet listing:
   - Recurring bills & installments tomorrow (`H-1`)
   - Budget reaching `80%`
   - Credit card / PayLater due in `3 days` (`H-3`)
2. If the user taps **Allow Notifications**, Kirafin requests OS permission via `expo-notifications`, runs `reminderScheduler.syncScheduledReminders()`, and schedules local notifications localized to active `locale` + `tonePersona` with exact amounts omitted by default (`showAmountInReminderNotif = false`).
3. Users can toggle each reminder type or opt into lockscreen amounts anytime in `Settings -> Reminders`.
