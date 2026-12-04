# Test Plan & Quality Gates: Kirafin

Kirafin enforces a **strict testing standard** across all financial logic, notification parsers, database role isolation, offline sync, AI fallbacks, and bilingual UI states. No task in `docs/TASKS.md` is complete until its automated test suite passes.

## 1. Coverage Thresholds & Mandatory Gates

| Package / Layer                                        | Test Framework                                     | Mandatory Coverage Target                    | Blocking CI? |
| ------------------------------------------------------ | -------------------------------------------------- | -------------------------------------------- | ------------ |
| `packages/core/src/math/`                              | Vitest                                             | **100%** statements & branches               | Yes          |
| `packages/core/src/budget/`, `analytics/`, `planning/` | Vitest                                             | **>= 95%** statements & branches             | Yes          |
| `packages/core/src/parsers/`                           | Vitest                                             | **>= 95%** + real bank fixtures              | Yes          |
| `packages/core/src/ai/` & `i18n/`                      | Vitest                                             | **100%** schema, redaction, & key parity     | Yes          |
| `supabase/migrations/` (RLS)                           | pgTAP / Supabase SQL tests                         | **100%** policy coverage across all 4 roles  | Yes          |
| `supabase/functions/`                                  | Deno test (`deno test`)                            | **>= 90%** (crypto, SSRF, proxy fallback)    | Yes          |
| `apps/mobile` & `apps/web` UI                          | React Native Testing Library / Vitest + Playwright | Critical user journeys + A11y + Theme parity | Yes          |

---

## 2. Unit Test Suites (`packages/core/tests/`)

### 2.1 Financial Math & Currency Precision

- Integer minor-unit formatting for `IDR` (`Rp45.000`, `Rp0`, `-Rp125.000`), `JPY`, `USD` (`$12.50`), `SGD`, `EUR`.
- `allocateExactShares()` remainder tests: `100000 / 3` -> `[33334, 33333, 33333]` (exact sum assertion across 100 random prime inputs).
- FX conversion using `base_amount_minor` with both API rate and manual override precedence.
- Credit card installment schedule generation across month-end dates (Jan 31 -> Feb 28/29 -> Mar 31).

### 2.2 Budgeting, Payday Cycles, Forecasting & Planning

- Payday cycle boundaries: day `1`, day `25`, day `31` in 28/29/30-day months, plus `previous_friday` and `next_monday` weekend shifts.
- Timezone boundary test: transaction at `2026-12-01T17:30:00Z` (`2026-12-02 00:30 WIB`) falls inside Dec 2 in `Asia/Jakarta`.
- 50/30/20 bucket totals and 80% warning / 100% breach status thresholds.
- Daily Safe-to-Spend when remaining days = `1`, `0` (edge clamp), or when upcoming bills exceed remaining budget (returns `0`, never negative NaN).
- Cashflow Forecast curve verifying scheduled recurring bills, installments, deficit date detection, and zero-history graceful fallback.
- Transparent Financial Health Score (0 to 100) boundary tests for all 4 pillars (Savings Rate, Budget Adherence, Emergency Fund, Debt-to-Income).
- Latte Factor leak detection (frequent small spends, transfer fees, delivery fees) and 1.5x category spike anomaly detection.
- Dynamic Emergency Fund calculation from trailing 3-month actual `Needs` (handles < 3 months of history gracefully).
- Zakat (2.5% = `250 bps`), Charity, and Tax allocation calculations on `income` transactions only (never triggered on `transfer` or debt repayments).

### 2.3 Parsers, Transfer Matching & Duplicate Detection

- **Indonesian bank & e-wallet notification fixtures:** real-world anonymized notification samples (debit, credit, QRIS, BI-FAST transfer, promo spam to ignore) for **every** built-in provider: BCA, Mandiri, BRI, BNI, BSI, Jago, SeaBank, Blu, GoPay, OVO, DANA, ShopeePay, LinkAja, plus custom user regex tests (including malformed regex safety / ReDoS guard).
- **Local voice slang parser (`id` & `en`):** `"makan siang 45rb"`, `"beli kopi 28k pakai GoPay"`, `"gaji 8,5jt masuk Mandiri"`, `"parkir goceng tunai"`, `"lunch 12.50 cash"`.
- **Local OCR receipt & transfer proof parser:** Indonesian minimarket receipts (subtotal vs discount vs PPN vs grand total), QRIS payment confirmations, and interbank transfer proofs with separate admin fee.
- **Internal transfer auto-matcher:** pairs opposite-sign transactions across two workspace wallets within 15 minutes with `0`, `Rp2.500`, and `Rp6.500` fee tolerance; rejects unrelated coincidental amounts outside window.
- **Statement imports:** CSV, `.xlsx`, and Bank PDF table row extraction + `dedupe_hash` duplicate suppression.
- **Indonesian NFC E-Money binary decoders (`packages/core/tests/emoney.test.ts`):** real-format hex APDU/FeliCa response fixtures for Mandiri e-money, BCA Flazz (Gen 1 & Gen 2), BNI TapCash, BRI BRIZZI, JakCard, MegaCash, and KMT Commuter verifying exact minor-unit balance parsing, card UID hashing, masked last-4 extraction, chip history row deduplication, and balance-delta fallback when history bytes are locked or empty.
- **Wallet card contrast & total balance filter (`packages/core/tests/walletsAppearance.test.ts`):** WCAG contrast luminance resolver for `text_color_mode = 'auto'` across light, mid-tone, and dark swatches/images, plus `include_in_total_balance` defaults (`true` for liquid/`e_money`, `false` for `credit_card`/`paylater`) and `wallet_groups` aggregation respecting `child` wallet subsets.
- **OS Reminder Scheduler & Lockscreen Privacy (`apps/mobile/tests/reminderScheduler.test.ts`):** verifies exact H-1 recurring bill, 80% budget once-per-cycle, and H-3 credit card / PayLater trigger computation, asserts exact rupiah amounts are omitted when `showAmountInReminderNotif = false`, and confirms notification copy respects active `locale` and `tonePersona`.

### 2.4 AI Contracts, Privacy Redaction & Bilingual Copy Parity

- `privacy_mode = true` redaction test: asserts bank account numbers (10+ digits), phone numbers, emails, raw transaction notes, and `image_base64` are completely stripped before outbound payload leaves client/proxy.
- AI structured JSON validator: parses clean JSON, strips accidental Markdown code fences, and triggers fallback cleanly on malformed model output.
- **Copywriting & Tone Integrity Test (`i18n.test.ts`):**
  - Verifies 100% key parity across `2 locales (id, en) x 5 personas (silly, professional, formal_brief, casual_friendly, toxic) = 10` tables.
  - Fails build if **any** copy string contains an em dash (`—`), forbidden AI buzzword (`AI Powered`, `Revolutionary`, `Seamless`, `Unlock`), or prohibited hate-speech/SARA terms.

---

## 3. Backend, Security & Sync Integration Tests

### 3.1 Supabase RLS Role Matrix Tests (`supabase/tests/rls.sql`)

Run against local/CI Postgres with 3 test identities in the same shared workspace (`owner`, `member`, plus `outsider`):

1. `member` can `SELECT`, `INSERT`, `UPDATE`, and `DELETE` transactions in every wallet of the workspace.
2. `member` is rejected when inserting into `workspace_members` or `workspace_invites`, or when updating workspace settings.
3. `owner` can insert members and invites, and can read the public AI config view.
4. The last active `owner` cannot demote themselves or be removed; the trigger raises an exception.
5. **No role** (including `owner` via client JWT) can `SELECT` `encrypted_api_key`, `encryption_iv`, or `encryption_tag` directly via PostgREST.
6. `outsider` receives 0 rows across every table.

### 3.2 Edge Function Security Tests (`supabase/functions/`)

- AES-256-GCM round-trip encryption/decryption with unique random IV per write.
- SSRF unit tests: reject `http://`, `http://127.0.0.1`, `https://169.254.169.254`, `https://10.0.0.1`, `https://192.168.1.5`, and HTTP `302` redirect targets.
- `ai-models`: normalizes standard `{ data: [{ id }] }` response AND returns `{ models: [], provider_supports_models_endpoint: false }` cleanly when upstream returns `404`.
- `ai-proxy`: simulates an upstream `400` / `415` unsupported-vision error and verifies automatic retry using `receipt_payload.ocr_text` returning `used_fallback_ocr: true`.
- `invite-redeem`: rejects expired, revoked, and max-used codes; returns `409 ALREADY_MEMBER` before consuming a use; inserts `workspace_members` with role `member`.
- `delete-account`: rejects unauthenticated calls; the atomic `delete_account` RPC transfers an owned shared workspace to the earliest remaining member, soft-deletes a workspace with no other member, and keeps ledger rows with `created_by IS NULL`. Verified by `supabase/tests/delete_account.sql`.

### 3.3 Offline Sync & Conflict Tests

- Create 10 mutations offline -> reconnect -> push outbox -> verify idempotency when pushed twice (duplicate `client_mutation_id` does not duplicate rows).
- Concurrent offline spending by two spouses on the same shared wallet -> verify post-sync `cached_balance_minor` equals exact `opening_balance + SUM(both transactions)`.
- Role conflict (a removed member pushes while offline) -> verify the failed mutation isolates cleanly without blocking sync pulls.

---

## 4. UI, Accessibility & Physical Android QA Checklist

### 4.1 Automated UI & A11y Checks

- Verify every primary screen renders Loading, Empty, and Error states without crashing.
- Verify `usePrivacyStore` defaults `isBalanceVisible = false` (`••••••`) on fresh mount and after lock timeout.
- Web Playwright checks: keyboard-only navigation (`Tab`, `Enter`, `Space`, `Escape` on modals), `:focus-visible` ring present, zero horizontal overflow at `360px`, `768px`, and `1280px` viewports, 200% text zoom with zero clipping, Light Mode and Dark Mode parity.

### 4.2 Physical Android APK Verification Checklist (Post GitHub Actions Build)

Run manually on an Android device after sideloading a milestone `.apk`:

- [ ] Cold launch -> Email/Google login -> 6-digit PIN creation -> Biometric unlock -> background lock timeout resets balance mask to `••••••`.
- [ ] Log transaction offline in Airplane Mode -> reconnect Wi-Fi -> appears in companion Web app within 5 seconds.
- [ ] Trigger real or test notification from supported Indonesian bank/e-wallet -> verify both `Draft Queue` mode and `Auto-Save + Undo` mode, plus Custom Regex Rule live test.
- [ ] Share a QRIS/transfer screenshot from WhatsApp/Gallery -> Kirafin opens Draft modal with OCR extracted total and duplicate check.
- [ ] Scan physical receipt offline (Local ML Kit OCR) AND online with a text-only custom AI model (verifying automatic OCR-text fallback).
- [ ] Add Android Home Screen Widget -> verify masked Safe-to-Spend toggle and 1-tap `Add`, `Voice`, `Scan` deep links.
- [ ] Join Family workspace as `child` via QR Code -> confirm only assigned allowance wallet is visible and child cannot edit/delete wallets or register new NFC e-money cards.
- [ ] Customize a bank wallet card (`Appearance` tab: crop `1.586:1` card image, upload `256x256` logo, test `Auto`/`Light`/`Dark` text contrast, toggle name/logo visibility) -> confirm photo stays local on device while color/icon/toggles sync to Web.
- [ ] Tap physical Indonesian e-money card (Mandiri e-money / BCA Flazz / BNI TapCash / BRIZZI / JakCard / KMT) on Android NFC -> verify chip balance & unread history preview (or balance-delta fallback) and 1-tap `Save & Sync`.
- [ ] Enable OS Reminders from the guided permission sheet -> verify scheduled local notification triggers for H-1 bill, 80% budget, and H-3 credit card / PayLater without leaking exact rupiah totals when lockscreen masking is active.
- [ ] Switch language (`id` <-> `en`) and test all 5 tone personas (`silly`, `professional`, `formal_brief`, `casual_friendly`, `toxic`) in UI and Kira Chat.
