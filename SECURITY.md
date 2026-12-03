# Security Architecture & Policy: Kirafin

## 1. Security Model Overview

Kirafin handles sensitive household financial records and user-supplied third-party AI API keys. Security controls are enforced across four layers: client storage, transport, Supabase PostgreSQL Row Level Security (RLS), and Edge Function isolation.

## 2. Authentication & Session Security

- **Identity providers:** Supabase Auth with Email + Password and Google Sign-In (PKCE OAuth flow on mobile and web).
- **Token storage:**
  - Mobile (`apps/mobile`): Supabase session refresh/access tokens stored inside hardware-backed `expo-secure-store` (Android Keystore / iOS Keychain), never plain AsyncStorage.
  - Web (`apps/web`): HTTP-only cookies managed via `@supabase/ssr` middleware.
- **Account sign-out cleanup:** Signing out immediately clears local SQLite/Dexie workspace tables, cached widget snapshots, and in-memory Zustand stores so switching accounts on a shared family device cannot expose prior workspace data.

## 3. Mandatory Mobile App Lock (PIN + Biometrics)

- Every authenticated mobile installation enforces a local **6-digit PIN** configured during onboarding (or first settings pass) alongside optional **Biometric Unlock** (Android BiometricPrompt / iOS Face ID / Touch ID via `expo-local-authentication`).
- **PIN hashing:** Never stored in plaintext. PIN is hashed with a per-install random 16-byte salt using PBKDF2-HMAC-SHA256 (100,000+ iterations) and stored in `expo-secure-store`.
- **Brute-force protection:** After 5 consecutive incorrect PIN entries, enforce progressive lockout cooldowns (30s -> 2m -> 10m -> require full Supabase re-authentication).
- **Auto-lock:** App locks automatically after returning from background past the configurable timeout (default 60 seconds) and automatically resets `isBalanceVisible` to `false`.
- **Screen capture protection:** Android `FLAG_SECURE` can be enabled on PIN/Security screens to block sensitive screenshots in the OS task switcher.

## 4. Workspace Role Isolation & RLS

- PostgreSQL Row Level Security (RLS) is enabled on **every** application table. No table is publicly readable via the `anon` key.
- **`child` role isolation:** enforced at both database RLS (`public.can_access_wallet`) and client query layers. A `child` user cannot read, insert, update, or delete transactions on any wallet outside their `child_wallet_assignments`, nor view household-wide net worth or unassigned wallets.
- **`viewer` role isolation:** read-only across workspace records; all write policies reject `viewer`.
- **`admin`-only boundaries:** only workspace `admin` can manage member roles, child wallet assignments, invite creation/revocation, and Custom AI Provider settings.
- **Invite codes:** high-entropy random codes, time-limited (default 48 hours), usage-capped, revocable by admin, and redeemed atomically via the `invite-redeem` Edge Function.

## 5. Custom AI Provider Security & SSRF Protection

### 5.1 Encrypted Storage of Workspace AI API Keys

- Workspace admins enter `base_url`, `api_key`, and `model_id` in Settings.
- `api_key` is encrypted server-side inside the `ai-proxy` Edge Function using **AES-256-GCM** with a unique random 96-bit IV per write and a 256-bit `AI_KEY_ENCRYPTION_SECRET` stored exclusively in Supabase Secrets.
- Column-level PostgreSQL grants revoke `SELECT` on `encrypted_api_key`, `encryption_iv`, and `encryption_tag` from `authenticated` and `anon` roles. Neither `co_admin`, `child`, `viewer`, nor even the `admin` client can read the raw key back after saving (only `api_key_last4` is shown).

### 5.2 SSRF Mitigation on Custom Base URLs

Because users supply an arbitrary OpenAI-compatible `base_url`, the Edge Functions (`ai-proxy` and `ai-models`) enforce strict URL validation before making any outbound `fetch`:

1. Require `https://` scheme in production (`http://` blocked unless `AI_PROXY_ALLOW_LOCALHOST=true` in self-hosted local development).
2. Resolve DNS and reject loopback (`127.0.0.0/8`, `::1`), link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), and private RFC1918 ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`) unless explicitly self-hosted.
3. Disable HTTP redirects (`redirect: 'error'`) on upstream AI fetches to prevent redirect-based SSRF bypasses.
4. Enforce strict payload size caps (max 4 MB image / 128 KB text) and upstream timeout (45s).

### 5.3 AI Privacy Mode & Prompt Safety

- **AI Privacy Mode** (default ON, toggleable in Settings) redacts bank names, account numbers, emails, phone numbers, raw transaction notes, and raw receipt images before calling external AI providers.
- **Draft-only execution:** AI responses cannot mutate financial records directly; every AI-parsed transaction requires explicit human confirmation.
- **No hate speech / SARA:** Kira system prompts enforce strict content boundaries across all personas, including `toxic`.

## 6. Android Notification Listener Privacy

- Android `NotificationListenerService` runs **100% on-device**.
- Only notifications whose `packageName` matches an enabled rule in `notification_rules` are inspected; all non-matching OS/chat/app notifications are discarded immediately in memory without logging or persistence.
- Raw notification text is stored only locally inside `notification_drafts` when Draft Queue mode is selected, and purged once approved or dismissed. It is never uploaded to Supabase.

## 7. Supply Chain & Open-Source Hygiene

- Commit `.env.example` only; enforce `.gitignore` for `.env*`, `*.keystore`, `*.jks`, and `google-services.json` secrets.
- Run dependency auditing (`pnpm audit --audit-level=high`) in GitHub Actions CI.
- Pin GitHub Actions by major version or commit SHA and limit `GITHUB_TOKEN` permissions to `contents: read` (plus `contents: write` only in release jobs).

## 8. Reporting a Vulnerability

If you discover a security issue in Kirafin:

1. **Do not** open a public GitHub Issue containing exploit details.
2. Report privately via GitHub Security Advisories (**Security -> Advisories -> Report a vulnerability**) on the repository.
3. Include reproduction steps, affected component (`mobile`, `web`, `core`, `supabase`), and potential impact. Maintainers aim to acknowledge reports within 72 hours and ship patched releases promptly.
