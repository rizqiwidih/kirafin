# AI Coding Agent Instructions: Kirafin (`AGENTS.md`)

This repository is built collaboratively by the project owner and AI coding agents directly inside **Antigravity Android (`aarch64`)**, with native Android APK compilation handled by GitHub Actions CI/CD. Follow every rule below without exception.

---

## 1. Mandatory Reading Order Before Editing Code

At the start of every new session, read these files first before touching any source code:

1. `docs/PROGRESS.md` (current milestone, settled ADRs, last session handoff)
2. `docs/TASKS.md` (exact next unchecked sub-task)
3. `docs/LESSONS.md` (known Antigravity Android, sync, math, and AI traps)
4. Domain-specific spec for your task (`docs/DATABASE.md`, `docs/API.md`, `docs/DESIGN-SYSTEM.md`, `docs/UI-SPEC.md`, `docs/COPYWRITING.md`, `docs/PROMPTS.md`, `SECURITY.md`).

Never contradict an ADR logged in `docs/PROGRESS.md` without explicit approval from the project owner.

---

## 2. Antigravity Android (`aarch64`) Shell Rules

Always export Android-safe paths before running `pnpm`, `node`, or `git`:

```bash
export PREFIX="/data/user/0/com.agy/files/usr"
export PATH="$PREFIX/bin:/data/user/0/com.agy/files/runtime/bin:$PATH"
export HOME="/data/user/0/com.agy/files"
export GIT_CONFIG_NOSYSTEM=1
export SSL_CERT_FILE="$PREFIX/etc/tls/cert.pem"
```

- **Never invoke `bwrap` or desktop sandboxes** (unsupported by Android kernel/SELinux).
- **Never attempt local Gradle Android APK compilation on-device** (insufficient ARM64 SDK/RAM). Verify mobile TypeScript/unit tests locally, and let `.github/workflows/android-apk.yml` compile the `.apk`.
- **Never modify `/data/user/0/com.agy/files/runtime/bin/*`**.
- **Bind web dev servers only to `127.0.0.1:3000` or `127.0.0.1:5173`**; never use ports `45157` or `45158`.

---

## 3. Non-Negotiable Engineering Standards

### 3.1 Financial Math & Domain Purity

- Keep `packages/core` 100% runtime-agnostic (zero imports from `react`, `react-native`, `expo-*`, `next`, or Node `fs`).
- Use **integer minor units (`amount_minor`)** only; floats for monetary totals are strictly forbidden.
- Never overwrite wallet balances blindly on sync; always recompute from `opening_balance_minor + SUM(non-deleted transactions)`.

### 3.2 Security & Role Boundaries

- Never hardcode secrets, Supabase `service_role` keys, or AI API keys in client apps or committed files.
- Never expose `workspace_ai_configs.encrypted_api_key` to clients; all AI calls route through `supabase/functions/ai-proxy`.
- Enforce `child` wallet isolation (`child_wallet_assignments`) in both PostgreSQL RLS policies and local SQLite/Dexie queries.
- Never skip SSRF checks on custom AI Base URLs inside Edge Functions.
- Keep Android notification parsing strictly on-device; never upload raw notifications to Supabase.

### 3.3 UI, Copywriting & Code Comment Standards (Antislop During Mode)

- **Zero em dashes (`—`)** in any UI text, prompt, comment, or documentation.
- **Zero AI buzzwords** (`AI Powered`, `Revolutionary`, `Seamless`, `Next Generation`, `Unlock`, `Elevate`) and **zero decorative emojis** in UI copy or code comments.
- **No fabricated numbers, fake testimonials, or `John Doe` filler data.**
- **Default masked balance:** `isBalanceVisible` must always initialize to `false` (`••••••`).
- **Every data screen ships all 3 states:** Loading, Empty (with cause + next action), and Error (with cause + retry).
- **Both Light and Dark themes must pass WCAG AA** using only `@kirafin/ui` tokens (never hardcode hex colors in screens).
- **Accessible controls:** minimum 44x44px touch targets with >= 8px gaps; semantic `<button>` / `<a href>` / `<label>` + `cursor: pointer` + `:focus-visible` rings on web.
- **Code comments:** explain _why_ (business rule, platform quirk, security invariant) in 1 to 2 short sentence-case lines; no decorative banners, no obvious restatements, no vague TODOs.
- **Toxic persona guardrail:** keep `toxic` copy and prompts sharply sarcastic about spending habits only; zero hate speech, slurs, or SARA content.

---

## 4. Mandatory Verification Gate Before Marking Any Task Done

Before checking off a task in `docs/TASKS.md` or declaring a feature complete, run and observe passing output for:

```bash
pnpm turbo typecheck
pnpm turbo lint
pnpm turbo test
```

- Financial math, parsers, budgets, forecasts, split bills, and i18n parity changes require **new or updated unit tests** (see `docs/TEST-PLAN.md`).
- Database migration changes must update both Drizzle (`apps/mobile/src/db/`) and Dexie (`apps/web/src/db/`) schemas plus RLS tests in the same commit.
- Never claim tests pass without executing the commands and verifying zero errors.

---

## 5. End-of-Session Handoff Protocol

Before ending a work session:

1. Check off completed items in `docs/TASKS.md`.
2. Append a concise session entry at the top of `docs/PROGRESS.md` listing files changed, commands run, pass/fail output, and the exact next task.
3. Log any newly discovered platform quirk or subtle bug fix in `docs/LESSONS.md`.
4. Update `CHANGELOG.md` under `[Unreleased]` for user-visible features or fixes.
