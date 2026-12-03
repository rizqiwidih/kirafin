# Deployment & CI/CD Specification: Kirafin

Kirafin is engineered to deploy and operate on **$0/month free-tier managed infrastructure** while compiling sideloadable Android `.apk` packages automatically through **GitHub Actions CI/CD** (free for public MIT open-source repositories).

## 1. Infrastructure Stack (Free Tier)

| Component                                | Service                              | Tier / Cost                            | Notes                                                                      |
| ---------------------------------------- | ------------------------------------ | -------------------------------------- | -------------------------------------------------------------------------- |
| Database, Auth, Realtime, Edge Functions | **Supabase**                         | Free Tier ($0)                         | 500 MB Postgres, 50K MAU Auth, 500K Edge Function invocations/month        |
| Companion Web App (`apps/web`)           | **Vercel** or **Cloudflare Pages**   | Hobby / Free ($0)                      | Automatic HTTPS preview deployments on PRs and production deploy on `main` |
| Android APK Build & Distribution         | **GitHub Actions + GitHub Releases** | Free for Public Repos ($0)             | Compiles debug APKs on push and signed release APKs on `v*` tags           |
| Optional Alternate Mobile Build          | **Expo EAS Build**                   | Free Tier ($0, limited monthly builds) | Optional fallback if needed for iOS builds later                           |

---

## 2. Backend Deployment (Supabase)

### 2.1 Initial Project Provisioning

1. Create a Supabase project in the **Southeast Asia (Singapore, `ap-southeast-1`)** region for lowest latency to Indonesian users.
2. Enable Authentication providers:
   - **Email + Password** (confirm email optional for private/family testing, enabled for public).
   - **Google OAuth** (configure Web, Android, and iOS Client IDs + callback URLs `https://<project-ref>.supabase.co/auth/v1/callback` and `kirafin://auth/callback`).
3. Generate and set the Edge Function encryption secret:

   ```bash
   # Generate a 32-byte random base64 secret locally
   openssl rand -base64 32
   supabase secrets set AI_KEY_ENCRYPTION_SECRET="<generated-secret>"
   ```
4. Push ordered SQL migrations and seed default Indonesian/English system categories + built-in bank notification rules:

   ```bash
   supabase db push
   ```
5. Deploy Edge Functions:

   ```bash
   supabase functions deploy ai-proxy --no-verify-jwt=false
   supabase functions deploy ai-models --no-verify-jwt=false
   supabase functions deploy invite-redeem --no-verify-jwt=false
   supabase functions deploy market-rates --no-verify-jwt=false
   ```

---

## 3. Web Companion Deployment (`apps/web`)

### Vercel Free Tier (Recommended for Next.js App Router)

1. Import the GitHub repository into Vercel and set **Root Directory** to `apps/web` (with monorepo build command `pnpm --filter @kirafin/web build` and install command `pnpm install --frozen-lockfile` from repo root).
2. Add environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`).
3. Every push to `main` deploys production automatically; every Pull Request receives an isolated preview URL.

---

## 4. Automated GitHub Actions Workflows (`.github/workflows/`)

### 4.1 Continuous Verification (`ci.yml`)

Triggers on every push and Pull Request to `main`:

1. `actions/checkout@v4` + `pnpm/action-setup@v4` + `actions/setup-node@v4` (Node 22 with pnpm cache).
2. `pnpm install --frozen-lockfile`
3. `pnpm turbo lint` (Biome)
4. `pnpm turbo typecheck` (`tsc --noEmit`)
5. `pnpm turbo test` (Vitest with coverage thresholds enforced)
6. `pnpm --filter @kirafin/web build`
7. `pnpm audit --audit-level=high`

### 4.2 Automated Android APK Build (`android-apk.yml`)

Triggers on:

- Manual trigger (`workflow_dispatch`) for on-demand builds.
- Push to `main` affecting `apps/mobile/**`, `packages/**`, or `package.json` -> builds a **Debug APK** uploaded as a downloadable GitHub Actions Artifact (retained 14 days).
- Git version tag push (`v*.*.*`, e.g. `v1.0.0`) -> builds a **Signed Release APK** and attaches it automatically to a GitHub Release!

**Build Steps inside `ubuntu-latest` Runner:**

1. Checkout repo, install Node 22, pnpm, and Java 17 (`actions/setup-java@v4`, distribution `temurin`).
2. Cache Gradle (`~/.gradle/caches`, `~/.gradle/wrapper`) and pnpm store for fast repeat builds (~4 to 7 minutes warm).
3. Inject `EXPO_PUBLIC_*` variables from GitHub Repository Secrets.
4. Run `pnpm --filter @kirafin/mobile exec expo prebuild --platform android --clean --non-interactive`.
5. For release tags: decode `ANDROID_KEYSTORE_BASE64` into `apps/mobile/android/app/release.keystore` and configure signing via Gradle properties.
6. Execute:
   - Push build: `cd apps/mobile/android && ./gradlew assembleDebug --no-daemon`
   - Release tag: `cd apps/mobile/android && ./gradlew assembleRelease --no-daemon`
7. Rename output to `kirafin-${VERSION}-${BUILD_TYPE}.apk`, compute SHA-256 checksum, and upload to GitHub Actions Artifacts (and GitHub Releases on tags).

### 4.3 Installing the Built APK on Your Android Phone

1. Open the GitHub repository -> **Actions** -> latest green **Android APK Build** run (or **Releases** for tagged versions).
2. Download `kirafin-<version>.apk` on your Android device.
3. Install directly (allow installation from your browser/Files app if prompted) or install via ADB/Shizuku (`pm install -r kirafin.apk`).

---

## 5. Google OAuth SHA-1 Fingerprint Checklist (Release & Debug APKs)

For Google Sign-In to work inside sideloaded APKs:

- Register the **debug keystore SHA-1** (for push builds) AND the **release keystore SHA-1** (for tagged builds) inside Google Cloud Console -> Credentials -> Android OAuth 2.0 Client ID matching package name `app.kirafin.mobile`.
- Keep the release `.keystore` backed up securely offline (losing it requires reinstalling the app fresh to upgrade).

---

## 6. Database Migration & Rollback Strategy

- **Forward-only additive migrations:** prefer adding nullable columns/tables before removing deprecated columns so older sideloaded APKs running offline continue syncing cleanly during family rollouts.
- **Emergency rollback:** Edge Functions and Vercel web deployments roll back in 1 click from their dashboards; previous APK versions remain downloadable under GitHub Releases.
- **Zero-downtime AI key rotation:** if `AI_KEY_ENCRYPTION_SECRET` ever requires rotation, support dual-key decryption (`AI_KEY_ENCRYPTION_SECRET_PREVIOUS`) during re-encryption before removing the old secret.
