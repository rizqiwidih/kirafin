# Modern Fintech Redesign, Onboarding, NFC Fix & Auto-Update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign Kirafin mobile into Modern Fintech Minimalism (Dark Charcoal `#0E110E`, Acid Lime `#C8F71F`, White Bottom Sheets `#FFFFFF`), add a zero-flicker First-Install Onboarding flow, fix the native Android NFC `"Unrecognized"` reader bug, and add In-App Android Auto-Update via GitHub Releases with zero core logic or backend regression.

**Architecture:** Update shared design tokens in `@kirafin/ui` (`packages/ui`) and `apps/web/src/app/globals.css`, extend `@kirafin/core` (`packages/core`) with Indonesian/English UI copy, nested currency parts, semver comparison, and expanded Indonesian e-money APDU/FeliCa decoding, upgrade the native Kotlin `kirafin-nfc-emoney` Expo module in place, and refactor `apps/mobile` around `@gorhom/bottom-sheet` + AsyncStorage-hydrated onboarding/route guard + `updateService`.

**Tech Stack:** Expo SDK 55, React Native 0.83, TypeScript, `@gorhom/bottom-sheet`, `react-native-reanimated` 4.2.1, `react-native-gesture-handler`, `@react-native-async-storage/async-storage`, `expo-font` (`@expo-google-fonts/plus-jakarta-sans`), `expo-haptics`, `expo-image-manipulator`, `expo-intent-launcher`, `expo-application`, `lucide-react-native`, `react-native-svg`, Kotlin (`android.nfc`), Vitest, Biome.

**Spec:** `docs/superpowers/specs/2026-12-03-redesign-onboarding-nfc-autoupdate-design.md`

## Global Constraints

- Zero changes to core financial math (`packages/core/src/math/`, `budget/`, `ledger/`, `planning/`), sync LWW engine, database schemas (`apps/mobile/src/db/schema.ts`, `apps/web/src/db/schema.ts`), or Supabase migrations/Edge Functions.
- `isBalanceVisible` must initialize to `false` (`••••••`) on every cold start; `child` wallet isolation must remain intact.
- Antislop During Mode active: zero em dashes, zero AI buzzwords, zero decorative emojis, zero fabricated numbers; Light and Dark themes must pass WCAG AA (>= 4.5:1 text, >= 3.0:1 control borders); minimum 44x44px touch targets with >= 8px gaps; every data screen implements Loading, Empty, and Error states.
- Android execution rule: run `pnpm install`, `pnpm turbo typecheck lint test`, and `next build` inside `$HOME/.kirafin-work` (executable `f2fs` directory) and sync changed files + `pnpm-lock.yaml` back to `/storage/emulated/0/Projects/Kirafin`. Never invoke `bwrap` or local Gradle APK compilation.

## Review Focus

1. **Cold-start onboarding gate flicker or PIN lock conflict:** If AsyncStorage hydration finishes after initial route mount or races with `hasStoredPin()`, Home flashes before Onboarding or PIN lock skips. Test hydration gate state transitions in `apps/mobile/tests/onboardingAndUpdate.test.ts`.
2. **NFC premature tag loss or unrecognized variant AIDs:** A momentary hand slip or Flazz Gen 2 / TapCash CEPAS / BRIZZI DESFire card must retry briefly or return structured `ERR_TAG_LOST` / `ERR_UNSUPPORTED_CARD`, never raw `"Unrecognized"`. Pin every issuer byte layout and malformed payload in `packages/core/tests/emoney.test.ts`.
3. **Nested currency formatting on non-IDR, zero, negative, or masked balances:** Splitting `Rp 1.250.000` into main + `.xxx` dimmed tail must handle `0`, `-500`, `150`, and `USD` without dropping signs or breaking `tabular-nums`. Pin in `packages/core/tests/nestedCurrency.test.ts`.
4. **GitHub Releases auto-update edge cases:** Offline startup, `404` when no formal `v*.*.*` release exists yet, missing `.apk` asset, or `v1.0.0-rc.1` vs `1.0.0` semver comparison must never crash startup or trigger false update prompts. Pin in `packages/core/tests/semver.test.ts`.
5. **WCAG AA contrast across Charcoal Dark, Stone Light, and White Bottom Sheets:** Acid Lime `#C8F71F` text fails on white; `accentText` in Light Mode and inside white Bottom Sheets must resolve to `#3F6212` (>= 7.4:1) while primary CTA fill `#C8F71F` pairs with `#111111` (~16:1). Pin in `packages/ui/tests/tokens.test.ts`.

---

### Task 1: Design System Anchor (`DESIGN.md`), `@kirafin/ui` Tokens, & Web CSS Parity

**Files:**
- Create: `DESIGN.md`
- Modify: `packages/ui/src/tokens/colors.ts`
- Modify: `packages/ui/src/themes/dark.ts`
- Modify: `packages/ui/src/themes/light.ts`
- Modify: `packages/ui/src/tokens/radii.ts`
- Modify: `packages/ui/src/tokens/typography.ts`
- Modify: `packages/ui/tests/tokens.test.ts`
- Modify: `apps/web/src/app/globals.css`

**Interfaces:**
- Produces: `KirafinColorTokens` (adds `avatarBg`, `sheetBg`, `sheetSurface`, `sheetHandle`, `autoCaptureDot`), `radii` (`sm: 10`, `md: 16`, `card: 20`, `sheet: 28`, `full: 9999`), WCAG-verified `darkTheme` (`#0E110E`, `#C8F71F`) & `lightTheme` (`#F6F7F5`, `#3F6212` `accentText`).

- [ ] **Step 1: Update `packages/ui/tests/tokens.test.ts` to test new tokens (`avatarBg`, `sheetBg`, `sheetSurface`, `sheetHandle`, `autoCaptureDot`) and WCAG AA contrast on both themes and white bottom sheet surface.**
- [ ] **Step 2: Run `pnpm --filter @kirafin/ui test` to confirm test fails before token updates.**
- [ ] **Step 3: Write `DESIGN.md`, update `packages/ui/src/tokens/*`, `packages/ui/src/themes/*`, and `apps/web/src/app/globals.css` with Charcoal (`#0E110E`), Acid Lime (`#C8F71F`), Olive Avatar (`#7A9A1E`), White Bottom Sheet (`#FFFFFF` / `#F4F4F5` / `#D4D4D8`), and high-contrast Light Mode tokens.**
- [ ] **Step 4: Run `pnpm --filter @kirafin/ui test && pnpm --filter @kirafin/ui typecheck` -> PASS.**

---

### Task 2: `@kirafin/core` Nested Currency Helper, Semver Comparator, & Bilingual UI Dictionary

**Files:**
- Create: `packages/core/src/math/nestedCurrency.ts`
- Create: `packages/core/src/sync/semver.ts`
- Modify: `packages/core/src/index.ts`
- Modify: `packages/core/src/i18n/dictionary.ts`
- Create: `packages/core/tests/nestedCurrency.test.ts`
- Create: `packages/core/tests/semver.test.ts`

**Interfaces:**
- Produces: `splitNestedCurrencyParts(amountMinor: number, currencyCode: string)` returning `{ sign: string; prefix: string; major: string; tail: string }`, `compareSemver(current: string, latest: string): -1 | 0 | 1`, `isUpdateAvailable(current: string, latestTag: string): boolean`, and bilingual UI copy keys (`UI_COPY_DICTIONARY`) for Onboarding, Home, Settings, NFC, and Auto-Update.

- [ ] **Step 1: Write failing unit tests in `packages/core/tests/nestedCurrency.test.ts` and `packages/core/tests/semver.test.ts`.**
- [ ] **Step 2: Run `pnpm --filter @kirafin/core test` to verify failing tests.**
- [ ] **Step 3: Implement `nestedCurrency.ts`, `semver.ts`, export them from `packages/core/src/index.ts`, and add `UI_COPY_DICTIONARY` (`id`/`en`) with zero em dashes.**
- [ ] **Step 4: Run `pnpm --filter @kirafin/core test && pnpm --filter @kirafin/core typecheck` -> PASS.**

---

### Task 3: Indonesian NFC E-Money Decoder & Native Kotlin `kirafin-nfc-emoney` Fix

**Files:**
- Modify: `packages/core/src/parsers/emoney/decoder.ts`
- Modify: `packages/core/tests/emoney.test.ts`
- Modify: `apps/mobile/modules/kirafin-nfc-emoney/android/src/main/java/app/kirafin/nfcemoney/KirafinNfcEmoneyModule.kt`
- Modify: `apps/mobile/modules/kirafin-nfc-emoney/src/index.ts`

**Interfaces:**
- Produces: `EmoneyNfcErrorCode = 'ERR_NFC_DISABLED' | 'ERR_NFC_UNSUPPORTED' | 'ERR_TAG_LOST' | 'ERR_UNSUPPORTED_CARD' | 'ERR_NFC_READ'`, `classifyNfcError(err: unknown): EmoneyNfcErrorCode`, updated `decodeIndonesianEmoneyScan` (handling Gen 1/Gen 2 Flazz, CEPAS TapCash, DESFire BRIZZI, Mandiri, JakCard, MegaCash, KMT FeliCa, malformed payloads), and upgraded `KirafinNfcEmoneyModule.kt` with `EXTRA_READER_PRESENCE_CHECK_DELAY = 5000`, retry backoff, safe multi-AID probes, and clean `disableReaderMode`.

- [ ] **Step 1: Expand `packages/core/tests/emoney.test.ts` with Flazz Gen 2, TapCash CEPAS, BRIZZI DESFire, short/empty response guards, and `classifyNfcError` assertions.**
- [ ] **Step 2: Run `pnpm --filter @kirafin/core test` to verify failing cases.**
- [ ] **Step 3: Update `packages/core/src/parsers/emoney/decoder.ts`, `apps/mobile/modules/kirafin-nfc-emoney/src/index.ts`, and `KirafinNfcEmoneyModule.kt`.**
- [ ] **Step 4: Run `pnpm --filter @kirafin/core test && pnpm --filter @kirafin/core typecheck` -> PASS.**

---

### Task 4: Install Mobile Dependencies, Configure Permissions & Env Variables

**Files:**
- Modify: `apps/mobile/package.json`
- Modify: `apps/mobile/app.config.ts`
- Modify: `apps/mobile/.env.example`
- Modify: `apps/mobile/src/lib/env.ts`
- Modify: `.github/workflows/android-apk.yml`
- Modify: `apps/mobile/tests/env.test.ts`

**Interfaces:**
- Produces: `mobileEnv.EXPO_PUBLIC_GITHUB_OWNER` (default `'rizqiwidih'`), `mobileEnv.EXPO_PUBLIC_GITHUB_REPO` (default `'kirafin'`), `version: '1.0.0'`, `"REQUEST_INSTALL_PACKAGES"` in `app.config.ts`, and Expo SDK 55-pinned packages (`@gorhom/bottom-sheet`, `react-native-reanimated@4.2.1`, `react-native-worklets@0.7.4`, `react-native-gesture-handler@~2.30.0`, `react-native-svg@15.15.3`, `@react-native-async-storage/async-storage@2.2.0`, `expo-font@~55.0.8`, `@expo-google-fonts/plus-jakarta-sans`, `expo-haptics@~55.0.18`, `expo-image-manipulator@~55.0.21`, `expo-intent-launcher@~55.0.16`, `expo-application@~55.0.19`, `expo-splash-screen@~55.0.25`, `lucide-react-native`).

- [ ] **Step 1: Add `EXPO_PUBLIC_GITHUB_OWNER` and `EXPO_PUBLIC_GITHUB_REPO` tests in `apps/mobile/tests/env.test.ts`.**
- [ ] **Step 2: Install dependencies cleanly inside `$HOME/.kirafin-work` and sync `pnpm-lock.yaml` + `apps/mobile/package.json`.**
- [ ] **Step 3: Update `app.config.ts`, `.env.example`, `apps/mobile/src/lib/env.ts`, and `.github/workflows/android-apk.yml`.**
- [ ] **Step 4: Run `pnpm --filter @kirafin/mobile test && pnpm --filter @kirafin/mobile typecheck` -> PASS.**

---

### Task 5: Mobile Design Foundation (Stores, Haptics, Typography, White Bottom Sheet, SVG Illustrations, Settings Hub)

**Files:**
- Modify: `apps/mobile/src/stores/usePreferencesStore.ts`
- Modify: `apps/mobile/src/hooks/useAppTheme.ts`
- Create: `apps/mobile/src/utils/haptics.ts`
- Create: `apps/mobile/src/components/NestedCurrencyText.tsx`
- Create: `apps/mobile/src/components/WhiteBottomSheet.tsx`
- Create: `apps/mobile/src/components/KirafinIllustrations.tsx`
- Modify: `apps/mobile/src/components/StateViews.tsx`
- Modify: `apps/mobile/src/components/WalletCardPreview.tsx`
- Create: `apps/mobile/app/settings/index.tsx`
- Modify: `apps/mobile/tests/securityAndStores.test.ts`

**Interfaces:**
- Produces: Persisted `usePreferencesStore` (`hasCompletedOnboarding`, `nickname`, `themeMode: 'dark'` default, `isHydrated`, `completeOnboarding`, `setNickname`), `WhiteBottomSheet`, `NestedCurrencyText`, `SkeletonBox`/`LoadingStateCard`, `triggerHaptic`, and `SettingsHubScreen`.

- [ ] **Step 1: Update `apps/mobile/tests/securityAndStores.test.ts` to verify default `themeMode === 'dark'`, `hasCompletedOnboarding === false`, `nickname`, and `isBalanceVisible === false`.**
- [ ] **Step 2: Implement persisted `usePreferencesStore` (`AsyncStorage`), `haptics.ts`, `NestedCurrencyText.tsx`, `WhiteBottomSheet.tsx`, `KirafinIllustrations.tsx`, updated `StateViews.tsx` (with skeleton loading + Lucide icons + Acid Lime CTAs), updated `WalletCardPreview.tsx` (`1.586:1` ISO ratio, `borderRadius: 20`), and `app/settings/index.tsx`.**
- [ ] **Step 3: Run `pnpm --filter @kirafin/mobile test && pnpm --filter @kirafin/mobile typecheck` -> PASS.**

---

### Task 6: First-Install Onboarding Flow & Zero-Flicker Route Guard

**Files:**
- Create: `apps/mobile/app/onboarding/index.tsx`
- Create: `apps/mobile/app/onboarding/setup.tsx`
- Create: `apps/mobile/app/onboarding/security.tsx`
- Modify: `apps/mobile/src/components/ReminderOptInModal.tsx`
- Modify: `apps/mobile/app/_layout.tsx`
- Create: `apps/mobile/tests/onboardingGate.test.ts`

**Interfaces:**
- Produces: Pure route decision helper `resolveInitialRoute({ isHydrated, hasCompletedOnboarding, pinChecked, isLocked })`, `OnboardingCarouselScreen` (4 slides on `#0E110E`, `"Lewati"`, Acid Lime pill `"Lanjut"`/`"Mulai Sekarang"`), `OnboardingSetupScreen` (nickname + quick first wallet preset + `"Lewati & atur nanti"`), `OnboardingSecurityScreen` (optional Sign-In + 6-digit PIN + `"Lanjut mode offline"`), `ReminderOptInModal` (white bottom sheet `"Mau diingatkan sebelum tagihan jatuh tempo?"`), and `RootLayout` wrapped in `GestureHandlerRootView` + `BottomSheetModalProvider` + `Plus Jakarta Sans` font loading + `SplashScreen.preventAutoHideAsync()`.

- [ ] **Step 1: Write unit tests in `apps/mobile/tests/onboardingGate.test.ts` covering hydration hold, `!hasCompletedOnboarding` -> `/onboarding`, `isLocked` -> `/(auth)/pin-lock`, and ready -> null.**
- [ ] **Step 2: Implement `onboarding/index.tsx`, `onboarding/setup.tsx`, `onboarding/security.tsx`, refactored `ReminderOptInModal.tsx`, and `app/_layout.tsx` with zero-flicker route guard.**
- [ ] **Step 3: Run `pnpm --filter @kirafin/mobile test && pnpm --filter @kirafin/mobile typecheck` -> PASS.**

---

### Task 7: Bottom Sheet-Driven Redesign Across Mobile Tabs & Screens

**Files:**
- Modify: `apps/mobile/app/(tabs)/_layout.tsx`
- Modify: `apps/mobile/app/(tabs)/index.tsx`
- Modify: `apps/mobile/app/(tabs)/wallets.tsx`
- Modify: `apps/mobile/app/(tabs)/transactions.tsx`
- Modify: `apps/mobile/app/(tabs)/budget.tsx`
- Modify: `apps/mobile/app/wallets/add.tsx`
- Modify: `apps/mobile/app/wallets/edit.tsx`
- Modify: `apps/mobile/app/wallets/scan-emoney.tsx`
- Modify: `apps/mobile/app/quick-add/keypad.tsx`
- Modify: `apps/mobile/app/quick-add/voice.tsx`
- Modify: `apps/mobile/app/quick-add/scan.tsx`
- Modify: `apps/mobile/app/(auth)/login.tsx`
- Modify: `apps/mobile/app/(auth)/register.tsx`
- Modify: `apps/mobile/app/(auth)/pin-lock.tsx`
- Modify: `apps/mobile/app/settings/language-tone.tsx`
- Modify: `apps/mobile/app/settings/reminders.tsx`
- Modify: `apps/mobile/app/ai/chat.tsx`
- Modify: `apps/mobile/app/ai/settings.tsx`
- Modify: `apps/mobile/app/notifications/rules.tsx`
- Modify: `apps/mobile/app/notifications/queue.tsx`
- Modify: `apps/mobile/app/planning/index.tsx`
- Modify: `apps/mobile/app/planning/investments.tsx`
- Modify: `apps/mobile/app/reports/index.tsx`
- Modify: `apps/mobile/app/import-export/index.tsx`
- Modify: `apps/mobile/app/workspace/switcher.tsx`
- Modify: `apps/mobile/app/workspace/members.tsx`
- Modify: `apps/mobile/app/workspace/invite.tsx`
- Modify: `apps/mobile/app/workspace/join.tsx`

- [ ] **Step 1: Redesign `(tabs)/_layout.tsx` (header with `#7A9A1E` initials avatar, workspace pill, `+ Tambah` Acid Lime pill, settings gear; bottom bar with Lucide icons + elevated Acid Lime `+` FAB).**
- [ ] **Step 2: Redesign `(tabs)/index.tsx` (concise 4-block Neobank dashboard with NestedCurrencyText, 4 quick pills, contextual banners, 5 recent transactions) and `(tabs)/wallets.tsx` (1.586:1 cards, E-Money stack, WhiteBottomSheet reconcile & balance breakdown).**
- [ ] **Step 3: Redesign `wallets/add.tsx` (3-col Indonesian bank grid with `#16A34A` dot), `wallets/edit.tsx` (pill tabs `Umum`/`Tampilan`, `expo-image-manipulator` crop, `BottomSheetTextInput`), and `wallets/scan-emoney.tsx` (white Bottom Sheet with SVG phone+card pulse, loading, 3 distinct errors, `"Coba Lagi"`, `"Buka Pengaturan NFC"`).**
- [ ] **Step 4: Redesign `(tabs)/transactions.tsx`, `(tabs)/budget.tsx` (WhiteBottomSheet for category limit & rule creation), `quick-add/*`, `(auth)/*`, `settings/*`, `ai/*`, `notifications/*`, `planning/*`, `reports/*`, `import-export/*`, and `workspace/*` using unified tokens, `lucide-react-native`, `expo-haptics`, safe-area padding, and `WhiteBottomSheet` where modal forms appear.**
- [ ] **Step 5: Run `pnpm turbo typecheck lint test` inside `$HOME/.kirafin-work` -> PASS.**

---

### Task 8: In-App Android Auto-Update via GitHub Releases

**Files:**
- Create: `apps/mobile/src/services/updateService.ts`
- Create: `apps/mobile/src/components/UpdateAvailableSheet.tsx`
- Modify: `apps/mobile/app/_layout.tsx`
- Modify: `apps/mobile/app/settings/index.tsx`
- Create: `apps/mobile/tests/updateService.test.ts`

**Interfaces:**
- Produces: `checkForGitHubReleaseUpdate()`, `downloadAndInstallApk(apkUrl, onProgress)`, `UpdateReleaseInfo`, `UpdateAvailableSheet` (white Bottom Sheet `#FFFFFF`, Acid Lime icon, version + release notes, Acid Lime progress bar `0-100%`, `"Update Sekarang"`, `"Nanti saja"`).

- [ ] **Step 1: Write unit tests in `apps/mobile/tests/updateService.test.ts` verifying asset selection (`.apk`), non-Android skip, 404/offline graceful null return, and semver gating.**
- [ ] **Step 2: Implement `updateService.ts` (`expo-file-system/legacy` `createDownloadResumable` + `getContentUriAsync`, `expo-intent-launcher`, `expo-application`), `UpdateAvailableSheet.tsx`, silent startup check in `_layout.tsx`, and `"Cek Pembaruan"` action in `settings/index.tsx`.**
- [ ] **Step 3: Run `pnpm --filter @kirafin/mobile test && pnpm --filter @kirafin/mobile typecheck` -> PASS.**

---

### Task 9: Final Verification Gate, Antislop Delivery Gate & Documentation Sync

**Files:**
- Modify: `DESIGN.md`
- Modify: `docs/DESIGN-SYSTEM.md`
- Modify: `docs/UI-SPEC.md`
- Modify: `docs/USER-FLOW.md`
- Modify: `docs/ENV.md`
- Modify: `docs/LESSONS.md`
- Modify: `docs/PROGRESS.md`
- Modify: `docs/TASKS.md`
- Modify: `CHANGELOG.md`

- [ ] **Step 1: Sync all updated workspace files to `$HOME/.kirafin-work`, run `pnpm turbo typecheck --force`, `pnpm turbo lint --force`, `pnpm turbo test --force`, and `pnpm --filter @kirafin/web build`.**
- [ ] **Step 2: Audit all modified files for zero em dashes (`—`), zero AI buzzwords, zero hardcoded secrets, and run the Antislop Delivery Gate checklist.**
- [ ] **Step 3: Update all documentation files (`docs/DESIGN-SYSTEM.md`, `docs/UI-SPEC.md`, `docs/USER-FLOW.md`, `docs/ENV.md`, `docs/LESSONS.md`, `docs/PROGRESS.md`, `docs/TASKS.md`, `CHANGELOG.md`) and re-verify `pnpm turbo lint` & `pnpm turbo test` pass cleanly.**
