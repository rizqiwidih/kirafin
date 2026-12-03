# Design Spec: Modern Fintech UI Redesign, Onboarding, NFC Fix & Auto-Update

**Date:** 2026-12-03
**Status:** Proposed (Pending Owner Approval)
**Scope:** Presentation layer (`packages/ui`, `apps/mobile`, `apps/web` token parity), Onboarding flow (`apps/mobile`), Native NFC Reader (`apps/mobile/modules/kirafin-nfc-emoney` + `packages/core/src/parsers/emoney`), In-App Android Auto-Update (`apps/mobile`), and Project Documentation (`DESIGN.md`, `docs/*`).

---

## 1. Intent & Why

Kirafin's core financial ledger, offline-first SQLite/Dexie sync, Supabase RLS, notification capture, and Kira AI proxy are already functional, but the mobile presentation layer still reflects an early prototype:
1. New installs land directly on Home instead of introducing core capabilities, personalizing the header avatar, setting up a first wallet, optionally configuring account/PIN, and requesting notification reminders contextually.
2. `apps/mobile/app/(tabs)/index.tsx` crowds 12 action buttons directly inside the Home Hero Card instead of separating primary daily actions from a dedicated Settings Hub and Bottom Sheet workflows.
3. Indonesian e-money NFC scanning fails with `"Unrecognized smartcard AID. Hold card closer and keep steady."` in `KirafinNfcEmoneyModule.kt` when cards disconnect briefly, use variant AIDs/commands (Mandiri e-money, Flazz Gen 1/Gen 2, TapCash, BRIZZI, JakCard, KMT), or require structured user guidance.
4. Standalone Android APK builds lack an in-app GitHub Releases updater.

## 2. Hard Constraints (Zero Core Logic & Backend Regression)

- **No changes to core financial math, sync LWW, parsers (non-emoney), or Supabase schemas/Edge Functions.**
- **No changes to Drizzle (`apps/mobile/src/db/schema.ts`) or Dexie (`apps/web/src/db/schema.ts`) database schemas or RLS policies.**
- **Security invariants preserved:** `isBalanceVisible` initializes to `false`, `child` wallet isolation stays enforced, no hardcoded secrets, and Android notification parsing stays strictly on-device.
- **Antislop During Mode active:** zero em dashes, zero AI buzzwords, zero decorative emojis, zero fabricated numbers, WCAG AA contrast in both Light and Dark themes, minimum 44x44px touch targets with >= 8px gaps, and full Loading / Empty / Error states on every data view.

## 3. Selected Approach: In-Place Modular Refactor + Unified `@kirafin/ui` Tokens (Option A)

We update `@kirafin/ui` tokens once so Mobile and Web share one coherent **Modern Fintech Minimalism** palette and typography scale, refactor `apps/mobile` screens in place around **Bottom Sheet-Driven UI** (`@gorhom/bottom-sheet`), add the `onboarding/` route group and `settings/index.tsx` hub, upgrade the existing `kirafin-nfc-emoney` Kotlin module (avoiding duplicate/conflicting native NFC dependencies), and add a pure-TS + Expo `updateService`.

**Alternative rejected:** Building parallel v2 mobile screens with separate tokens would split the design system and create visual inconsistency across tabs and modals.

---

## 4. Visual Direction & Layout Architecture (Modern Fintech Minimalism)

### 4.1 Design Dials & Identity
- **Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 2`
- **Default Theme Mode:** `themeMode` initializes to `'dark'` on first install so Kirafin launches directly into the Dark Charcoal Neobank aesthetic, while keeping a working `System / Dark / Light` switcher in Settings Hub (`R-34` / `AGENTS.md` WCAG AA parity).
- **Main Canvas (Dark Theme):** Dark Charcoal (`#0E110E`), elevated cards (`#161A16` / `#1D221D`), primary text `#FFFFFF`, secondary muted `#8E928E`.
- **Light Theme (WCAG AA Parity):** Soft stone canvas (`#F6F7F5`), card surface `#FFFFFF`, grouped surface `#F4F4F5`, primary text `#111111`, secondary `#525852`, `accentText` `#3F6212` (>= 7.4:1 on `#FFFFFF` / `#F6F7F5`).
- **Interactive Bottom Sheets & Modals (Mobile):** Clean white surface (`#FFFFFF`), top corner radii `28`, `#D4D4D8` drag handle, grouped option containers `#F4F4F5`, dark translucent backdrop (`rgba(14, 17, 14, 0.72)`).
- **Primary Accent:** Acid Lime (`#C8F71F`) with `#111111` text on CTAs (`~16:1` contrast), used selectively at primary decision points (`Simpan`, `Izinkan notifikasi`, `Update Sekarang`, `Lanjut`, `+ Tambah`), plus Olive/Lime (`#7A9A1E`) for the user initials avatar in the Home header.
- **Typography:** `Plus Jakarta Sans` loaded via `expo-font`, `tabular-nums` on all monetary figures, and **Nested Currency Typography** (`Rp` prefix + large bold `700` integer groups, smaller muted `.xxx` last 3 digits).
- **Iconography & Illustrations:** `lucide-react-native` (chosen intentionally for 1.75px uniform geometric stroke harmony with Plus Jakarta Sans; excludes AI clichés such as sparkles/robots) and custom `react-native-svg` illustrations (onboarding slides, phone + NFC card sensor placement, empty states).
- **Radius Hierarchy:** `10-12px` inputs/rows, `16px` grouped containers, `20px` ISO `1.586:1` bank wallet cards, `28px` top radius on bottom sheets, `9999px` pill CTAs, header `+ Tambah`, close `×`, and segmented `Umum`/`Tampilan` tabs.

### 4.2 Concise Home & Navigation Cleanup
1. **Tab Header (Persistent on Primary Tabs):**
   - **Left:** `#7A9A1E` circular avatar showing user nickname initials (tapping opens Settings Hub) + compact Workspace Switcher pill (`Pribadi v`).
   - **Right:** Conditional Pending Drafts / Sync indicator, pill-shaped Acid Lime `+ Tambah` quick-context button (adds transaction on Home/Transaksi, wallet on Dompet, budget on Anggaran; hidden for `viewer`), and Settings gear icon. Account Sign-In and PIN Lock controls move out of the header into Settings Hub.
2. **Bottom Navigation Bar:** 4 primary tabs (`Home`, `Transaksi`, `Anggaran`, `Dompet`) + central elevated `+` Quick-Add FAB (`R-03` >= 44px hit targets, safe-area inset aware).
3. **Home Body (4 concise blocks):**
   - **Balance & Safe-to-Spend Hero Card:** Nested Currency total recorded balance (`••••••` by default with Eye toggle), `"Rincian saldo tercatat"`, Daily Safe-to-Spend + payday countdown + cycle progress bar, and 4 concise pill/icon actions (`Catat`, `Suara`, `Scan`, `Tanya Kira`).
   - **Contextual Alerts (data-driven only):** Auto-saved 1-tap Undo banner, Pending Notification Drafts card, or Internal Transfer Merge banner.
   - **Quick Access Strip (2 compact links):** `Laporan & Skor` and `Target & Aset` (or reached from Budget/Wallets without bloating the Hero Card).
   - **Recent Transactions (5 rows):** Clean icon + merchant/category + wallet + signed amount, with Skeleton Loading, Empty State, and Error State.
3. **Settings Hub (`apps/mobile/app/settings/index.tsx`):** Centralizes Account & Cloud Sync, Theme (`System`/`Dark`/`Light`), Security (PIN & Biometrics), Reminders & FX Ticker, Language & Tone Persona, Bank Notification Rules, Kira AI Provider, Import & Export, Workspace & Members, and **"Cek Pembaruan"** (In-App Auto-Update).
4. **Bottom Sheet-Driven Workflows (`@gorhom/bottom-sheet`):**
   - Add Wallet (`wallets/add.tsx` / sheet): 3-column Indonesian bank/e-wallet grid with `#16A34A` auto-notification dot, `Credit Card`, `PayLater`, `E-Money Card`, `Wallet Group`, and Asset shortcuts.
   - Edit Wallet (`wallets/edit.tsx` / sheet): Pill segmented control (`Umum` | `Tampilan`), live `1.586:1` card preview, `expo-image-picker` + `expo-image-manipulator` crop (`1260x794` card, `256x256` logo), color swatches, `Auto`/`Light`/`Dark` contrast scrim, `BottomSheetTextInput`.
   - Quick-Add (`quick-add/keypad.tsx`, `voice`, `scan`) inside bottom-sheet-aligned modals with `BottomSheetTextInput` / `SafeAreaView` and `expo-haptics`.
   - Scan E-Money (`wallets/scan-emoney.tsx`): White bottom sheet with SVG phone + NFC wave guide, real-time states, and result preview.
   - Notification Opt-In & Auto-Update: White bottom sheets (`#FFFFFF`) with Acid Lime CTAs.

---

## 5. First-Install Onboarding Flow (`apps/mobile/app/onboarding/`)

1. **Hydration & Route Guard (`app/_layout.tsx`):**
   - Persist `hasCompletedOnboarding`, `nickname`, and preferences via `@react-native-async-storage/async-storage`.
   - Hold native splash screen (`expo-splash-screen`) or clean `#0E110E` boot gate until AsyncStorage hydration + PIN state + session check finish (zero Home flicker).
   - If `!hasCompletedOnboarding` -> `router.replace('/onboarding')`.
   - Else if `isLocked` -> `router.replace('/(auth)/pin-lock')`.
   - Else -> `(tabs)`.
2. **Step 1: Welcome Carousel (`onboarding/index.tsx`, 3-4 slides):**
   - Dark Canvas `#0E110E`, crisp `react-native-svg` vector visual per slide (Multi-dompet & kartu, Scan saldo e-money NFC instan, Pengingat tagihan & anggaran, Kendali penuh offline/keluarga), minimal indicator dots, top-right `"Lewati"`, Acid Lime pill `"Lanjut"` / `"Mulai Sekarang"`.
3. **Step 2: Quick Personalization & Initial Wallet (`onboarding/setup.tsx`):**
   - Nickname input (populates header `#7A9A1E` initials avatar; saved in `usePreferencesStore` / `useSessionStore`).
   - Quick 1-tap Indonesian bank/e-wallet/cash preset selector + optional opening balance, plus `"Lewati & atur nanti"` option.
4. **Step 3: Optional Account & 6-Digit PIN (`onboarding/security.tsx`):**
   - Optional Supabase Email/Google sign-in for cloud sync and/or 6-digit PIN + Biometrics setup, with clear `"Lanjut mode offline"` / `"Nanti saja"` skip button.
5. **Step 4: Contextual Notification Permission Bottom Sheet:**
   - Triggered before entering Home: `"Mau diingatkan sebelum tagihan jatuh tempo?"` listing 3 concrete benefits (`H-1` tagihan rutin, `80%` batas anggaran, `H-3` jatuh tempo kartu kredit/PayLater), Acid Lime pill `"Izinkan notifikasi"` and secondary `"Nanti saja"`. Sets `hasCompletedOnboarding = true` and routes to `/(tabs)`.

---

## 6. NFC Reader Fix (`kirafin-nfc-emoney` + `@kirafin/core` + UI)

### 6.1 Native Kotlin Upgrades (`KirafinNfcEmoneyModule.kt`)
- Keep `NfcAdapter.FLAG_READER_NFC_A | FLAG_READER_NFC_B | FLAG_READER_NFC_F | FLAG_READER_SKIP_NDEF_CHECK` and pass `Bundle` with `NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY = 5000` to prevent premature disconnect while probing APDUs.
- Add retry-with-backoff helper (`max 2 retries`, `90ms` delay) on transient `TagLostException` / `IOException` during card touch stabilization, and guard `disableReaderMode` cleanly in `finally` and `cancelScan`.
- Expand multi-issuer probing (each probe wrapped safely so non-matching SW bytes never throw and abort remaining issuers):
  1. **FeliCa (`NfcF` - KMT Commuter):** Validate `idm.size >= 8`, try service `0x090F` and `0x100B` block 0 reads + optional history block reads.
  2. **Mandiri e-money:** Probe `00A40400080000000000000001` and `00A4040008000000000000000100`, read PAN (`00B300003F` / `00B30000`), read balance (`00B500000A`), and attempt log records if exposed.
  3. **BCA Flazz (Gen 1 & Gen 2):** Probe Gen 1 (`00A404000B666C617A7A636172643130` -> `805C000004` / `805C000204`), Gen 2 / ISO AIDs (`00A4040007A00000000101`, `00A4040005B000000001`, DESFire `905A000003...` + `906C000001` / `805C000004`).
  4. **BNI TapCash:** Probe `00A4040007A0000000000001` and CEPAS `00A4040007A0000003410001` with `80320003040000000004` and `9032030000` fallback.
  5. **BRI BRIZZI:** Select DESFire AID (`905A000003010000`, `905A000003000001`, `905A000003000000`) before `906C000000` / `906C000001` / `9060000000`, plus ISO fallback `00A4040006F40000000001`.
  6. **JakCard / MegaCash:** Probe `00A4040005F000000001` and `00A4040005F000000003` -> `805C000004` / `00B0...`.
- Emit structured error codes (`ERR_NFC_DISABLED`, `ERR_NFC_UNSUPPORTED`, `ERR_TAG_LOST`, `ERR_UNSUPPORTED_CARD`, `ERR_NFC_READ`), never raw `"Unrecognized..."` text.

### 6.2 Core Decoder & Bottom Sheet UX
- Update `packages/core/src/parsers/emoney/decoder.ts` to handle Gen 1 / Gen 2 Flazz, TapCash CEPAS, BRIZZI DESFire, Mandiri, JakCard, MegaCash, and KMT byte endianness safely (`readUint32Le` / `readUint32Be` / `readUint24Be` + trailer stripping for `9000`, `9100`, `61xx`) with unit tests covering every issuer and malformed-length guard.
- In `"Pindai e-money"` Bottom Sheet (`#FFFFFF`):
  - Ready state: SVG phone + card near camera with subtle NFC pulse (respecting reduced motion) + `"Tempelkan kartu di bagian belakang HP, dekat kamera, lalu tahan 2 detik"`.
  - Reading state: loading indicator while APDU transceive runs.
  - Distinct Error states: NFC disabled (with `"Buka Pengaturan NFC"`), `ERR_TAG_LOST` (`"Kartu terlepas terlalu cepat, tempel dan tahan kembali"`), `ERR_UNSUPPORTED_CARD` (`"Kartu belum didukung. Gunakan Mandiri e-money, Flazz, TapCash, Brizzi, JakCard, atau KMT"`), each with `"Coba Lagi"` and haptic feedback.

---

## 7. In-App Android Auto-Update (`apps/mobile`)

- **Config & Permissions (`app.config.ts`, `package.json`, `.env.example`, `.github/workflows/android-apk.yml`):**
  - Install `expo-file-system` (already present, use `expo-file-system/legacy` or v55 `File` API safely), `expo-intent-launcher`, `expo-application`.
  - Add `"REQUEST_INSTALL_PACKAGES"` to `android.permissions`.
  - Set `version: '1.0.0'` in `app.config.ts`.
  - Add `EXPO_PUBLIC_GITHUB_OWNER` (`rizqiwidih`) and `EXPO_PUBLIC_GITHUB_REPO` (`kirafin`) to `.env.example`, `apps/mobile/src/lib/env.ts`, `docs/ENV.md`, and `.github/workflows/android-apk.yml`.
- **Service (`apps/mobile/src/services/updateService.ts` + pure semver helper `updateVersion.ts`):**
  - Compare `release.tag_name.replace(/^v/, '')` against `Application.nativeApplicationVersion` using pure semantic version comparator (tested in Vitest).
  - Select `.apk` asset from `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`.
  - Download with `createDownloadResumable` to `cacheDirectory` reporting `0-100%` progress, then resolve `getContentUriAsync()` and open installer via `IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: contentUri, flags: 1, type: 'application/vnd.android.package-archive' })`.
- **UI:**
  - White `#FFFFFF` Bottom Sheet with Acid Lime icon, version badge, release notes (`body`), Acid Lime progress bar, `"Update Sekarang"` and `"Nanti saja"`.
  - Runs silently on app startup (`Platform.OS === 'android'`, silent fail offline / 404), plus manual `"Cek Pembaruan"` button inside `settings/index.tsx`.

---

## 8. Bilingual Copy & Documentation Sync

- Add all new Indonesian and English strings for Onboarding, Home cleanup, Settings Hub, Bottom Sheets, NFC error/ready states, and Auto-Update to `packages/core/src/i18n/dictionary.ts` with 100% parity verified by `i18n.test.ts`.
- Sync `DESIGN.md`, `docs/DESIGN-SYSTEM.md`, `docs/UI-SPEC.md`, `docs/USER-FLOW.md`, `docs/ENV.md`, `docs/LESSONS.md`, `docs/PROGRESS.md`, `docs/TASKS.md`, and `CHANGELOG.md` after all tests/typechecks/lints pass.
