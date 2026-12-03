# Environment Configuration: Kirafin

This document lists every environment variable required across the monorepo, where each secret lives, and how to configure the local Antigravity Android environment safely.

## 1. Secret Placement Policy

- **Public client keys only** (`EXPO_PUBLIC_*`, `NEXT_PUBLIC_*`) may exist in `apps/mobile/.env` and `apps/web/.env.local`. Never place Supabase `service_role`, encryption keys, or user AI API keys in client `.env` files.
- **Server-only secrets** live exclusively in **Supabase Secrets** (`supabase secrets set`) for Edge Functions and in **GitHub Actions Repository Secrets** for CI/CD APK builds.
- **Workspace AI API keys** are entered at runtime by workspace admins in Settings, encrypted in Supabase, and never written to `.env` files.

## 2. Mobile App (`apps/mobile/.env`)

```bash
# Supabase project connection (safe public anon key, protected by RLS)
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<supabase-anon-key>

# Google OAuth Client IDs for Google Sign-In
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<google-web-client-id>.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=<google-android-client-id>.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<google-ios-client-id>.apps.googleusercontent.com

# App deep link scheme & companion web URL (for invite links)
EXPO_PUBLIC_APP_SCHEME=kirafin
EXPO_PUBLIC_WEB_BASE_URL=https://kirafin.vercel.app

# Environment label (development | preview | production)
EXPO_PUBLIC_APP_ENV=development

# GitHub Releases repository for Android in-app auto-updates
EXPO_PUBLIC_GITHUB_OWNER=rizqiwidih
EXPO_PUBLIC_GITHUB_REPO=kirafin
```

## 3. Web Companion (`apps/web/.env.local`)

```bash
# Supabase connection (public anon key, RLS enforced)
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<supabase-anon-key>

# Canonical public URL (used for OAuth callbacks and invite links)
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Environment label (development | preview | production)
NEXT_PUBLIC_APP_ENV=development
```

## 4. Supabase Edge Functions Secrets

Configure these via Supabase CLI (`supabase secrets set KEY=VALUE`) or the Supabase Dashboard under **Project Settings -> Edge Functions -> Secrets**:

| Variable                    | Required      | Description                                                                                                                    |
| --------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `SUPABASE_URL`              | Auto-injected | Supabase project URL                                                                                                           |
| `SUPABASE_ANON_KEY`         | Auto-injected | Supabase anon key for JWT-scoped calls                                                                                         |
| `SUPABASE_SERVICE_ROLE_KEY` | Auto-injected | Service role key used strictly inside verified server paths (`invite-redeem`, encrypted key lookup after RLS/membership check) |
| `AI_KEY_ENCRYPTION_SECRET`  | **Yes**       | 32-byte base64-encoded AES-256-GCM master key for encrypting workspace AI API keys (`openssl rand -base64 32`)                 |
| `FX_API_BASE_URL`           | Optional      | Free FX rate endpoint (default: `https://open.er-api.com/v6/latest/IDR`)                                                       |
| `CRYPTO_API_BASE_URL`       | Optional      | Free crypto spot endpoint (default: `https://api.coingecko.com/api/v3/simple/price`)                                           |
| `GOLD_SPOT_API_URL`         | Optional      | Optional free gold spot endpoint; falls back to manual override if unavailable                                                 |
| `AI_PROXY_TIMEOUT_MS`       | Optional      | Upstream timeout for custom AI endpoints (default: `45000`)                                                                    |
| `AI_PROXY_ALLOW_LOCALHOST`  | Optional      | `false` in production (SSRF protection; see `SECURITY.md`)                                                                     |

## 5. GitHub Actions CI/CD Secrets

Configure under GitHub Repository **Settings -> Secrets and variables -> Actions**:

| Secret                                 | Used By                          | Description                                           |
| -------------------------------------- | -------------------------------- | ----------------------------------------------------- |
| `EXPO_PUBLIC_SUPABASE_URL`             | `android-apk.yml`, `ci.yml`      | Public Supabase URL baked into release APK            |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY`        | `android-apk.yml`, `ci.yml`      | Public Supabase anon key baked into release APK       |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`     | `android-apk.yml`                | Google OAuth Web client ID                            |
| `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | `android-apk.yml`                | Google OAuth Android client ID matching release SHA-1 |
| `EXPO_PUBLIC_WEB_BASE_URL`             | `android-apk.yml`                | Deployed web companion URL                            |
| `EXPO_PUBLIC_GITHUB_OWNER`             | `android-apk.yml`                | GitHub repository owner for Android auto-updates      |
| `EXPO_PUBLIC_GITHUB_REPO`              | `android-apk.yml`                | GitHub repository name for Android auto-updates       |
| `ANDROID_KEYSTORE_BASE64`              | `android-apk.yml` (release tags) | Base64-encoded release `.keystore` file               |
| `ANDROID_KEYSTORE_PASSWORD`            | `android-apk.yml` (release tags) | Keystore password                                     |
| `ANDROID_KEY_ALIAS`                    | `android-apk.yml` (release tags) | Signing key alias                                     |
| `ANDROID_KEY_PASSWORD`                 | `android-apk.yml` (release tags) | Signing key password                                  |

Debug APK builds on normal pushes do not require a release keystore and use Android's debug keystore automatically.

## 6. Antigravity Android Local Environment Setup

When developing directly on Antigravity Android (`aarch64`), install Node.js and Git through `pkg` and export Android-safe environment variables:

```bash
export PREFIX="/data/user/0/com.agy/files/usr"
export PATH="$PREFIX/bin:/data/user/0/com.agy/files/runtime/bin:$PATH"
export HOME="/data/user/0/com.agy/files"
export GIT_CONFIG_NOSYSTEM=1
export SSL_CERT_FILE="$PREFIX/etc/tls/cert.pem"

# One-time toolchain installation on Antigravity Android
pkg update
pkg install nodejs git
npm install -g pnpm
agy-fix-paths
```

### Port Binding Rules on Android

- Bind `apps/web` to `127.0.0.1:3000` (default) or `127.0.0.1:5173`.
- Never bind ports `45157` or `45158` (reserved by Antigravity core).
- Avoid running heavy native Gradle Android builds on-device; rely on GitHub Actions `android-apk.yml` for APK compilation.

## 7. Runtime Environment Validation

Both `apps/mobile` and `apps/web` validate required `PUBLIC` environment variables at startup using a Zod schema (`src/lib/env.ts`). Missing required variables fail fast with a clear configuration message rather than crashing later on network requests.

## 8. Supabase Dashboard Authentication Configuration

To support mobile email confirmation deep links and Google OAuth on physical Android devices, configure the following inside the Supabase Dashboard under **Authentication**:

1. **URL Configuration -> Site URL:** `https://kirafin.vercel.app` (replace default `http://localhost:3000`).
2. **URL Configuration -> Redirect URLs:** add:
   - `kirafin://auth/callback`
   - `kirafin://**`
   - `https://kirafin.vercel.app/auth/callback`
3. **Providers -> Google:** enable Google provider and supply Google Cloud Web OAuth Client ID + Client Secret with authorized redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`.
