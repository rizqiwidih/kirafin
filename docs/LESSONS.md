# Lessons Learned & Known Issues: Kirafin

This document records verified platform traps, architectural workarounds, and known limitations so neither human contributors nor AI agents repeat past mistakes.

---

## 1. Development Environment Constraints (Antigravity Android `aarch64`)

### KI-01: Native Android APK Compilation Cannot Run Reliably On-Device

- **Cause:** The primary development environment runs on Android ARM64 (`aarch64`) with ~1.4 GB available RAM and no Linux `x86_64` Android SDK/NDK toolchain. React Native + Expo Prebuild + Hermes + Gradle requires `x86_64`/macOS SDK binaries and 6 to 8 GB RAM.
- **Mitigation:** Run code editing, Biome linting, TypeScript typechecking, Vitest tests, and Next.js / Expo Web previews locally on Antigravity Android. Delegate all native Android `.apk` builds to GitHub Actions (`.github/workflows/android-apk.yml`) on free public-repo `ubuntu-latest` runners.

### KI-02: Git Configuration Path on Android Termux/AGY Userspace

- **Cause:** Prebuilt `git` binaries on Android may probe `/data/data/com.termux/files/usr/etc/gitconfig` and fail with safe-directory or missing-path warnings on `/storage/emulated/0/Documents/`.
- **Mitigation:** Always set `export GIT_CONFIG_NOSYSTEM=1`, `export SSL_CERT_FILE="$PREFIX/etc/tls/cert.pem"`, and run `git config --global --add safe.directory "/storage/emulated/0/Documents/Kirafin"`. Never use `!gh auth git-credential` (invokes nonexistent `/bin/sh` on unrooted Android).

### KI-03: Reserved Ports on Antigravity Android

- **Cause:** Ports `45157` and `45158` are reserved by Antigravity core.
- **Mitigation:** Bind local dev servers strictly to `127.0.0.1:3000` (Next.js) or `127.0.0.1:8081` (Metro/Expo Web).

### KI-13: Android Shared Storage (`/storage/emulated/0`) Mounts `noexec` Without Symlinks

- **Cause:** Android FUSE shared storage blocks `symlink()` (`EACCES`) and mounts `noexec`, blocking `pnpm` `.bin` symlinks, native CLI binaries (`@biomejs/cli-android-arm64`), and `dlopen()` of `.node` addons (`rollup.android-arm64.node`, `@tailwindcss/oxide-android-arm64`).
- **Mitigation:** Keep the canonical Git repository in `/storage/emulated/0/Projects/Kirafin`, and execute `pnpm install`, `pnpm turbo`, and `next build` inside an executable `f2fs` runner directory under `$HOME/.kirafin-work` (syncing `pnpm-lock.yaml` back to `/storage/emulated/0/Projects/Kirafin`).

### KI-14: Turborepo npm Binary Panics on Android & `agy-fix-paths` CRLF Shebang

- **Cause:** npm's `@turbo/linux-arm64` glibc binary panics with `assertion failed: output.write(&bytes).is_ok()` on Android, and `turbo.json` `"ui": "tui"` crashes under sandboxed PTYs. Separately, `$PREFIX/bin/agy-fix-paths` fails with `/system/bin/sh^M: bad interpreter` due to CRLF line endings.
- **Mitigation:** Install native Android `turbo` via `pkg install turbo`, export `TURBO_BINARY_PATH="$PREFIX/bin/turbo"`, and keep `"ui": "stream"` in `turbo.json`. Global Node CLIs like `pnpm` use `#!/usr/bin/env node` and work without `agy-fix-paths`.

### KI-15: Next.js 16 Turbopack Requires Native Bindings Unavailable on `android/arm64`

- **Cause:** `next build` defaults to Turbopack, which throws an unsupported platform error on `android/arm64` even after downloading `@next/swc-wasm-nodejs`.
- **Mitigation:** Configure `next dev --webpack` and `next build --webpack` in `apps/web/package.json` along with `extensionAlias` in `apps/web/next.config.ts`.

---

## 2. Mobile Platform Limitations & OEM Quirks

### KI-04: Android OEM Battery Killers Stop `NotificationListenerService`

- **Cause:** Xiaomi (MIUI / HyperOS), Samsung (One UI Deep Sleep), Oppo/Realme (ColorOS), and Vivo aggressively kill background listeners after screen-off, silently stopping automatic bank notification capture.
- **Mitigation:** Surface a dedicated diagnostic card inside `Settings -> Notification Rules` checking Android battery optimization status (`isIgnoringBatteryOptimizations`) with a 1-tap shortcut to disable battery restrictions and enable Autostart guidance. Rebind the listener service cleanly via `requestRebind()` on app launch.

### KI-05: iOS Cannot Read Third-Party Bank/E-Wallet Notifications

- **Cause:** Apple iOS sandboxing provides no equivalent to Android's `NotificationListenerService`.
- **Mitigation:** Hide Android Notification Listener screens cleanly on iOS (`Platform.OS === 'android'`). On iOS, emphasize Share Sheet transfer screenshots, ML Kit Receipt Scan, Voice Dictation, and bank statement CSV/PDF imports.

### KI-06: Indonesian Bank Notification Wording Changes Without Notice

- **Cause:** Bank apps (myBCA, Livin', BRImo, Wondr, GoPay, DANA, OVO) periodically update notification wording and formatting across app releases, breaking static regexes.
- **Mitigation:** Store notification parsing rules as data (`notification_rules` table + JSON presets), ship a **Custom Regex Rule Builder with live Test Notification input**, and isolate per-bank regression fixtures under `packages/core/tests/parsers/notifications/` so updates require editing a rule rather than shipping a binary update.

---

## 3. Financial Math & Sync Edge Cases

### KI-07: IEEE 754 Floating-Point Drift on Currency & Split Remainders

- **Cause:** Storing `0.1 + 0.2` in JS floats or splitting `Rp100.000 / 3` naively creates `Rp1` rounding drift that breaks wallet reconciliation.
- **Mitigation:** Store every monetary value as `BIGINT` minor units (`amount_minor`), validate `Number.isSafeInteger`, and use `allocateExactShares()` so split parts always sum identically to the parent total.

### KI-08: Last-Write-Wins Balance Overwrites in Shared Family Wallets

- **Cause:** If two spouses log expenses offline at the same time and sync raw `wallet.balance` columns, one spouse's expense silently disappears from the wallet total.
- **Mitigation:** Never treat `cached_balance_minor` as the authoritative merge field. Always recompute `cached_balance_minor = opening_balance_minor + SUM(non-deleted transactions)` after every sync pull or local mutation.

### KI-09: Midnight Timezone Mismatch on Payday Cycles

- **Cause:** Storing transactions in UTC (`2026-12-01T17:30:00Z` = `2026-12-02 00:30 WIB`) and grouping by UTC date shifts late-night Indonesian transactions into the wrong calendar day or budget cycle.
- **Mitigation:** Keep `occurred_at` in UTC ISO-8601 for global ordering, but compute Financial Calendar buckets and Payday Cycle boundaries using the workspace's local IANA timezone (default `Asia/Jakarta`).

---

## 4. Custom AI Provider & Backend Free-Tier Traps

### KI-10: OpenAI-Compatible Providers Differ on `/models` and Image Payloads

- **Cause:** Some custom OpenAI-compatible gateways omit `GET /models` (returning `404`/`405`), wrap JSON outputs in Markdown code fences despite instructions, or reject `image_url` content arrays when using text-only models (such as DeepSeek-Chat or text-only Llama models).
- **Mitigation:**
  1. Treat `/models` `404`/`405` gracefully and fall back to manual Model ID input.
  2. Strip Markdown fences and validate with Zod + 1 repair retry before falling back to local deterministic parsers.
  3. Automatically fall back from Vision mode to sanitized local ML Kit OCR text whenever the upstream model returns `400`/`404`/`415`/`422` on an image payload.

### KI-11: Supabase Free Tier Inactivity Pause & Free FX API Limits

- **Cause:** Supabase Free Tier projects pause after 7 days of zero database activity, and free public FX/crypto APIs enforce rate limits.
- **Mitigation:**
  1. Because Kirafin is offline-first, temporary Supabase unavailability never blocks logging or reading local data.
  2. Cache `market_rates` in PostgreSQL (6h FX TTL, 30m crypto/gold TTL), return stale cached values cleanly if upstream APIs fail, and support per-holding `manual_price_minor` overrides.

### KI-12: Indonesian Bank PDF e-Statement Format Variance & Password Protection

- **Cause:** Monthly PDF statements from BCA, Mandiri, BRI, and BNI use different multi-line table layouts and are frequently password-protected (e.g. birth date).
- **Mitigation:** Support an optional PDF password prompt in the Import UI, keep bank-specific statement extractors modular inside `packages/core/src/parsers/statements/`, always show an editable row-preview table before committing imports, and enforce `dedupe_hash` duplicate flagging.

### KI-13: Vitest Node Runner Fails on Native `expo-sqlite` Imports Inside Mobile Services

- **Cause:** Importing a mobile service module in Vitest (`node` environment) that also imports `expo-sqlite` or Drizzle's Expo SQLite adapter fails with `Cannot find module '.../expo-sqlite/build/SQLiteDatabase'`.
- **Mitigation:** Isolate pure orchestration logic (`outboxPush.ts`, `pinCrypto.ts`, `lww.ts`) into modules with zero `expo-*` or React Native imports, re-export from the SQLite-connected service module, and import the pure module in unit tests.

### KI-16: Expo SDK 55 Native Modules Require `expo-module-gradle-plugin` & Exact `bundledNativeModules` Ranges

- **Cause:** Custom modules in `apps/mobile/modules/*/android/build.gradle` applying bare `kotlin-android` fail Gradle `:compileDebugKotlin` with unresolved `expo.modules.*` references. Separately, caret ranges like `"react-native-screens": "^4.10.0"` resolve to `4.30.1`, breaking `@react-native/codegen@0.83.10` (`showColumn` `React.ElementRef` check).
- **Mitigation:** Use `plugins { id 'com.android.library'; id 'expo-module-gradle-plugin' }` in custom Expo native modules, and pin native UI packages (`react-native-screens@~4.23.0`, `react-native-safe-area-context@~5.6.2`) to match `expo/bundledNativeModules.json`.

### KI-17: Deno 2.x `no-import-prefix` & GitHub Actions `secrets` Context Rules

- **Cause:** `deno lint` v2.x rejects direct `https:` imports in source files (`no-import-prefix`), and GitHub Actions rejects workflows referencing `secrets.*` inside step-level `if:` expressions.
- **Mitigation:** Map Edge Function dependencies in `supabase/functions/deno.json` `"imports"` and import bare specifiers. Pass optional CI secrets via step `env:` and check `[ -z "$SECRET_VAR" ]` inside the bash `run:` block.

### KI-18: `assembleDebug` APKs Require Metro Server (`index.android.bundle` Missing)

- **Cause:** Building Android APKs with `./gradlew assembleDebug` omits embedded `index.android.bundle` JavaScript bytecode, throwing `Unable to load script` when sideloaded standalone on a physical phone without Metro on `localhost:8081`. Additionally, Metro inlines `EXPO_PUBLIC_*` variables during the Gradle bundling phase, not during `expo prebuild`.
- **Mitigation:** Run `./gradlew assembleRelease --no-daemon` for standalone sideloadable APKs (Expo SDK 55 defaults `buildTypes.release` to `signingConfigs.debug` when no release keystore is configured) and expose all `EXPO_PUBLIC_*` env vars at the GitHub Actions job `env:` level.

### KI-19: React Native Hermes on Android Omits `globalThis.crypto`

- **Cause:** Android Hermes does not define `globalThis.crypto.getRandomValues` or `randomUUID`, crashing `generateUuidV7()`, `generateInviteCode()`, `hashPinWithSalt()`, and `@supabase/supabase-js` PKCE auth immediately at app boot.
- **Mitigation:** Declare `expo-crypto` in `apps/mobile/package.json` and import `src/polyfills/crypto.ts` (wiring `ExpoCrypto.getRandomValues` and `ExpoCrypto.randomUUID` onto `globalThis.crypto`) as the first import in `apps/mobile/app/_layout.tsx` and headless widget entrypoints.

### KI-20: Android NFC `IsoDep` Premature Disconnects & Missing `GET RESPONSE` (`61xx`)

- **Cause:** Short default reader presence-check intervals and unguarded `dep.transceive()` calls caused valid Indonesian e-money cards (especially Flazz Gen 2, TapCash CEPAS, BRIZZI DESFire, and cards returning `SW1=0x61` chaining) to fail early with a misleading `"Unrecognized smartcard AID"` error.
- **Mitigation:** Pass `EXTRA_READER_PRESENCE_CHECK_DELAY = 5000` in `enableReaderMode`, add `TagLostException` stabilization retries, chain `00 C0 00 00 <Le>` on `61xx` responses, probe variant issuer AIDs safely, and surface structured error codes (`ERR_TAG_LOST`, `ERR_UNSUPPORTED_CARD`, `ERR_NFC_DISABLED`) in the UI.

### KI-21: Expo SDK 55 Reanimated v4 & `expo-file-system/legacy` Requirements

- **Cause:** Expo SDK 55 bundles `react-native-reanimated@4.2.1`, which requires `react-native-worklets@0.7.4` for `@gorhom/bottom-sheet`, while `createDownloadResumable` and `getContentUriAsync` live under `expo-file-system/legacy`.
- **Mitigation:** Pin native module versions directly against `expo/bundledNativeModules.json`, import `expo-file-system/legacy` in `updateService.ts`, and wrap Zustand `persist` AsyncStorage adapters with a safe in-memory fallback for Node Vitest suites.

### KI-22: Android `BottomSheetModal` Portal Stacking, `fontWeight` Font Clipping & Supabase Deep-Link Redirects

- **Cause:** `@gorhom/bottom-sheet` `BottomSheetModal` portals to root `BottomSheetModalProvider`, rendering underneath native Android `transparentModal` stack windows; pairing `fontWeight` with weight-encoded `PlusJakartaSans_*` `fontFamily` triggers Android synthetic bold/fallback clipping (noticeable on `"Lewati"`); synchronous `100_000`-round JS PBKDF2 stalls Hermes UI threads; and omitting `emailRedirectTo` in mobile `signUp()` defaults Supabase confirmation links to `http://localhost:3000`.
- **Mitigation:** Wrap inline `@gorhom/bottom-sheet` `<BottomSheet>` inside a native `<Modal transparent statusBarTranslucent>` in `WhiteBottomSheet.tsx`; remove `fontWeight` wherever explicit `PlusJakartaSans_*` weights are specified; use native Android `SecretKeyFactory` (`PBKDF2WithHmacSHA256`) via `kirafin-crypto` with `pbkdf2Async` fallback; and pass `emailRedirectTo: kirafin://auth/callback` alongside an `app/auth/callback.tsx` route, `Linking` listener, 6-digit OTP fallback, and `/auth/v1/settings` Google provider pre-check.

### KI-23: Offline Bootstrap `'offline-local-user'` Breaks Supabase RLS & Cross-Device Restore

- **Cause:** Initial offline workspaces used `createdBy: 'offline-local-user'` (rejected by Postgres UUID & `created_by = auth.uid()` RLS) and omitted `workspace_members` & `user_profiles` cloud provisioning, while post-login sync only pulled deltas for the newly generated local workspace ID instead of discovering existing cloud workspaces. Separately, SQLite `notification_rules` omitted in-memory `packageAliases` on hydration and `bills_subscriptions` stored `remind_days_before_json` vs Postgres `remind_days_before` arrays.
- **Mitigation:** Rebind `'offline-local-user'` records/outbox payloads to `auth.uid()` upon cloud auth, upsert `user_profiles`, `workspaces`, and `workspace_members` (`admin`) via `ensureCloudWorkspaceProvisioned()`, discover existing cloud workspaces via `workspace_members` (pruning empty initial local bootstrap placeholders), translate `bills_subscriptions` reminder arrays in `syncEngine.ts`, and rehydrate builtin `packageAliases` in `listNotificationRules()`.

### KI-24: Expo Modules Imported into Node Vitest Must Avoid Top-Level `expo-modules-core` Imports

- **Cause:** Importing `requireOptionalNativeModule` from `expo-modules-core` directly inside crypto/helper modules pulled by Node Vitest specs pulls `react-native/index.js` Flow `import typeof` syntax and fails Rollup parsing.
- **Mitigation:** Access JSI-registered Expo SDK 55 modules cleanly via `globalThis.expo?.modules?.KirafinCrypto` inside lightweight wrapper bridges when the module has a pure TypeScript/Node fallback (`pbkdf2Async`), keeping Vitest 100% dependency-free.

### KI-25: Supabase PostgreSQL `.upsert()` on New `workspaces` Fails RLS Before Membership Exists

- **Cause:** Calling `supabase.from('workspaces').upsert(..., { onConflict: 'id' })` generates `INSERT ... ON CONFLICT DO UPDATE`, which causes PostgreSQL to enforce the `UPDATE` policy (`workspaces_update_admin` checking `get_workspace_role(id)`) BEFORE any `workspace_members` row exists for the creator (`403` / `42501`). Similarly, `workspace_members_insert_admin_or_creator` queries `public.workspaces` under `workspaces_select_member` RLS.
- **Mitigation:** Use `.insert()` (ignoring `23505`) during `ensureCloudWorkspaceProvisioned()`, schedule debounced background outbox sync (`scheduleWorkspaceSync()`) inside `useInvalidateWorkspace()`, and apply `20261204000007_fix_workspace_bootstrap_rls.sql` (`OR created_by = auth.uid()` on `workspaces_select_member` + `AFTER INSERT` creator-member trigger).

---

## 5. Branding Lesson

### L-01: Verify Local Fintech Trademarks Before Scaffolding Namespaces

- **Lesson:** During specification, the initial working name collided with an existing OJK/Kominfo-registered Indonesian app (`finku.id`). Renaming early to **Kirafin** (with assistant **Kira**) before writing code avoided painful package, bundle ID, deep-link, and GitHub repo renames later.
