# SAVVR Parity Design

- Date: 2026-12-04
- Status: awaiting owner approval
- Scope owner: Kirafin repository owner
- Reference artifact: `SAVVR_app.savvr.mobile_4.3.109.apks`

## 1. Intent

Kirafin should reach SAVVR's consumer UI/UX and feature set, excluding the Business module and every subscription or monetization surface, while keeping Kirafin's existing stack:

- `apps/mobile` (Expo React Native, Expo Router, Android native modules)
- `apps/web` (Next.js App Router PWA)
- `packages/core` (deterministic domain engine)
- `packages/ui` (tokens and themes)
- `supabase/` (PostgreSQL, RLS, Edge Functions)
- GitHub Actions `android-apk.yml` as the only APK build path

Delivery stays push-only: no local Gradle build, no new backend service, no new build pipeline.

Workspace roles reduce to `owner` and `member` for the whole product.

## 2. Evidence and reference policy

Static analysis of the shipped artifact produced these facts (REA evidence in `Projects/savvr-rea/`):

| Fact | Value |
| --- | --- |
| APKS SHA-256 | `6f8339e2a70bea2a0043d3eb3f995cd81914a545051b918b141300854ba3befe` |
| Package / version | `app.savvr.mobile` / 4.3.109 (438) |
| App layer | Capacitor WebView, `webDir=packages/web/dist-spa` |
| Web bundle | 240 parsed JavaScript files, 35 route patterns, 182 feature chunks |
| Backend observed | Supabase Auth plus `https://api.savvr.app/api/*` REST |
| Protection | PairIP application wrapper and license activity |
| Evidence ids | JS `ev_fbcf8026d4ebc5e76c98fbc619d2d0b7180a2799d5f47516a21be41f76e6d954`, Android `ev_716503aa9bb008114d8e31d9a25f489a022bfd60cdf3977bd19b9a56824e546f` |

Design tokens extracted from the shipped CSS: Space Grotesk, `--lime #d4ff00`, `--ink #121212`, `--canvas #f5f5f5` (light) and `#0d0d0d` (dark), `--line #ececec`, positive `#157a41`, negative `#c42f36`, warning `#e59a00`, pill radius `999px`, sheet radius `30px`, card radius `20px`.

**Reference policy: behavior only.** The bundle is minified, ships no source maps, and the Android package is a proprietary Play-distributed app. Kirafin will not copy SAVVR source, CSS, assets, copy, article text, or API implementation. SAVVR routes, API paths, field names, interaction flows, and formulas are treated as a behavioral specification; logic is reimplemented in TypeScript inside `packages/core` with Kirafin tests. This removes copyright risk and keeps the code maintainable. The owner authorized running the shipped app on their device, so captured outputs may be used as test vectors.

## 3. Goals, non-goals, anti-goals

### Goals

1. Visual and interaction parity for consumer screens: dashboard, wallets, transactions, budget, calendar, reports, streak, AI chat, profile, settings, couple views, help and legal.
2. Feature parity for consumer capabilities SAVVR has and Kirafin lacks: couple loans and couple-specific views, duplicate dismissal, category merge, credit-card statement payment, e-money terminal mapping, avatar customization, public calculators.
3. Owner/member role model across schema, RLS, invites, screens, and tests.
4. Account deletion that satisfies Play Store policy.
5. Keep Kirafin-exclusive capabilities: family/couple workspaces, offline-first outbox sync, split bills, zakat/charity/tax pockets, health score, forecast, multi-issuer NFC e-money, bank notification capture, BYO AI, bilingual personas.

### Non-goals

- Business/UMKM module: organizations, approvals, payables/receivables workflows, fixed assets, connecting wallets, business reports, business credits.
- Article content and the article hub: the owner does not want editorial content in this release.
- Subscriptions, billing, paywalls, pro tiers, coins, credits, org pricing, trial eligibility.
- SAVVR's `api.savvr.app` backend, its API contracts, or any SAVVR source code, assets, branding, article text, or copy.
- Audit log, double-entry accounting, Open Banking credential scraping.
- iOS release work beyond keeping the shared Expo code compiling.

### Anti-goals

- Shipping a screen whose only evidence is a minified guess.
- Depending on external CDNs or services for avatars, articles, or rates.
- Reintroducing child/viewer roles through the back door after the role migration.

## 4. Decisions

| # | Decision | Rationale |
| --- | --- | --- |
| D1 | Approach A: evolve the existing monorepo in place | Reuses the domain engine, sync layer, CI, and native modules |
| D2 | Roles `owner` and `member` only | Owner instruction; removes child/viewer complexity |
| D3 | Adopt SAVVR visual language in `packages/ui` | UI/UX parity is an explicit requirement |
| D4 | No SAVVR code reuse; behavioral reimplementation | Minified, no source maps, proprietary, PairIP |
| D5 | Supabase remains the only backend | No new service, push-to-APK stays unchanged |
| D6 | No article hub or article content | Owner decision: no editorial content in this release |
| D7 | Avatars are generated locally (emoji plus color), no network | Offline-first and privacy |
| D8 | Family workspace stays, but flat roles | Preserves Kirafin users without child restrictions |

## 5. Approaches considered

| Approach | Trade-off | Verdict |
| --- | --- | --- |
| A. In-place evolution | Large diff in existing app; touches RLS, tests, screens | Chosen |
| B. Second app in the monorepo | Clean slate but duplicates navigation, state, and CI; schema still shared | Rejected |
| C. Web-first replica then RN port | Fast visual iteration but implements everything twice and delays APK | Rejected |

## 6. Domain and backend changes

### 6.1 Migration 007: role simplification

- Replace enum `member_role` with `('owner', 'member')`.
- Map existing rows: `admin` to `owner`; `co_admin`, `child`, `viewer` to `member`.
- Exactly one owner per workspace. Where a workspace has multiple admins, the earliest-joined admin becomes owner and the rest become members.
- Drop `child_wallet_assignments`.
- `workspace_invites`: `role` is always `member`; drop `assigned_wallet_ids`.
- Rewrite `get_workspace_role` and `can_access_wallet`: owner has full access; member has read/write on workspace ledger data and no rights on membership, invites, AI config, or workspace deletion.
- Owner-only surfaces: invite, remove member, change workspace settings, configure AI, delete workspace.
- Deleting a workspace or account follows section 6.5.

Data consequence: existing child wallet isolation and viewer read-only behavior disappear. This is accepted by the owner decision; it must be documented in `PROGRESS.md` as a superseding ADR.

### 6.2 Migration 008: feature tables

All tables follow the existing conventions: UUIDv7 primary keys, `updated_at`, `deleted_at`, `version`, `updated_by_device_id`, RLS enabled.

| Table | Purpose | Key fields |
| --- | --- | --- |
| `couple_loans` | Money lent between two workspace members | `workspace_id`, `lender_user_id`, `borrower_user_id`, `principal_minor`, `remaining_minor`, `due_date`, `note`, `status` |
| `couple_loan_payments` | Partial or full repayment | `loan_id`, `amount_minor`, `paid_at`, `transaction_id` (nullable) |
| `credit_card_statements` | Statement cycle and payment state | `wallet_id`, `cycle_key`, `statement_amount_minor`, `minimum_due_minor`, `due_date`, `paid_at`, `payment_transaction_id` |
| `emoney_terminals` | Terminal id to label and category mapping | `workspace_id`, `terminal_id`, `label`, `category_id`, `last_seen_at` |
| `duplicate_dismissals` | Dismissed duplicate suggestions | `workspace_id`, `signature`, `kind`, `transaction_id`, `dismissed_by` |


`user_profiles` gains `avatar_style`, `avatar_seed`, `avatar_bg` for local avatar rendering. `locale_mode` gains `ms` only if the owner approves the translation work.

Server-side functions:

- `merge_categories(source_id, target_id)` RPC, owner-only: reassign transactions, transaction splits, budgets, auto-category rules, recurring rules, bills and subscriptions, then soft-delete the source in one transaction. The merge entry point lives in a new Settings category management screen.
- `credit_card_statement` generation: computed in `packages/core` from transactions and installments, persisted on demand; paying a statement records a transfer from a bank wallet to the card wallet.
- `delete-account` Edge Function: authenticated, deletes the caller's auth user in a transaction. Owned workspaces with other members transfer ownership to the earliest remaining member; personal workspaces with no other member are deleted; local clients wipe SQLite/Dexie, secure store, and widget snapshots on success.

### 6.3 Local persistence

- Drizzle SQLite migration and Dexie version bump mirror the new tables.
- Outbox support for `couple_loans`, `couple_loan_payments`, `credit_card_statements`, `emoney_terminals`, `duplicate_dismissals`, and avatar profile fields.
- Sign-out wipes all new local data.

### 6.4 Edge Functions

No new AI, rate, or sync service. One new function (`delete-account`) plus the existing `ai-proxy`, `ai-models`, `market-rates`, and `invite-redeem`.

### 6.5 Account deletion semantics

Deletion is immediate, not a 30-day soft delete. The app shows what will be deleted, requires re-authentication, and returns a confirmation. Owned shared workspaces transfer to the earliest member; if none remain, the workspace is deleted.

Existing `created_by NOT NULL REFERENCES auth.users(id)` columns (`workspaces`, `transactions`, `workspace_invites`) would block an auth delete. Migration 008 changes these to `ON DELETE SET NULL` and adds a `(deleted user)` display fallback, so shared ledger history survives without the deleted identity. `workspace_invites.created_by` rows belonging to the deleted user are revoked and soft-deleted before the auth delete. The order is fixed: revoke invites, transfer ownership, null authorship, delete auth user, then wipe the client. This makes the Play Store deletion requirement true in practice, not a support form.

### 6.6 Exact output capture

The owner asked for SAVVR-exact output on the money calculators. Scope: KPR calculator, 50/30/20 calculator, and the number/rounding formatting those screens display. Anything without a deterministic public surface stays an inference and is labeled as such.

Method, validated on 2026-12-04:

1. Drive the public calculator pages `https://savvr.app/kalkulator-kpr` and `https://savvr.app/kalkulator-budget-50-30-20` in headless Chromium with a fixed clock. The in-app copies of those routes return "Halaman tidak ditemukan", and `/dashboard` redirects to `/auth`, so the public pages are the authoritative deterministic surface.
2. Capture input/output pairs for a fixed matrix: price, down payment, tenor, fix/floating or flat scheme; income, payday day, and calendar edge cases.
3. If a screen exists only behind login, the owner opens it on the device and supplies screenshots; values are transcribed into the same matrix. Wireless debugging would replace this if enabled.

First captured vectors (stored in `Projects/savvr-rea/vectors/`): KPR annuity 850 jt with 170 jt down payment, 3.75% for 3 years then 11% floating over 20 years gives Rp4.031.641 rising to Rp6.593.370 at month 37, Rp810,2 jt interest, payoff December 2046; the 15-year case gives Rp3.163.175 rising to Rp4.278.711; 50/30/20 with Rp8.000.000 income and payday 25 gives Rp4.000.000 / Rp2.400.000 / Rp1.600.000 and Rp304.761 per day over 21 days.

Captured vectors currently live in `Projects/savvr-rea/vectors/` with the route, inputs, outputs, capture method, clock, and screenshots; P2 copies them into `packages/core/tests/fixtures/savvr-vectors/` and keeps the same metadata. The Kirafin implementation is written from the formula behavior, then a parity test asserts exact equality. Minified bundle inspection is allowed only to explain a mismatch, never copied into Kirafin source.

## 7. Client changes

### 7.1 Design tokens

`packages/ui` moves to the SAVVR language:

| Token | Value |
| --- | --- |
| Canvas light / dark | `#F5F5F5` / `#0D0D0D` |
| Ink | `#121212` (light text `#FFFFFF`) |
| Surface | `#FFFFFF` / `#1C1C1C` |
| Soft surface | `#F2F2F2` / `#262626` |
| Line | `#ECECEC` / `#333333` |
| Accent | `#D4FF00` with `#121212` foreground |
| Positive / negative / warning | `#157A41` / `#C42F36` / `#E59A00` |
| Typography | Space Grotesk 400/500/600/700, tabular numbers |
| Radii | pill `999`, sheet `30`, card `20`, control `14`, chip `9` |

Light mode is the default presentation; dark mode remains a full parity theme. Kirafin name, Kira assistant, and all assets stay Kirafin-owned.

### 7.2 Screen map

| SAVVR surface | Kirafin destination | Work |
| --- | --- | --- |
| `/dashboard` | `(tabs)/index` | reskin, parity layout |
| `/wallets` | `(tabs)/wallets` | reskin, terminal mapping entry |
| transactions | `(tabs)/transactions` | reskin, duplicate dismissal |
| `/budget` | `(tabs)/budget` | reskin |
| `/calendar` | `reports/calendar` | parity layout |
| reports | `reports/index` | reskin |
| `/streak` | `reports/streak` (new) | extract streak card |
| `/savvy` | `ai/chat` | reskin |
| `/profile` | `profile/index` (new) | avatar customization |
| `/settings`, `/settings/theme`, `/settings/notifications` | `settings/index`, `settings/reminders` | reskin, regroup |
| `/help`, `/terms`, `/privacy` | `legal/*` (new) | bundled markdown |
| `/hapus-akun`, `/settings/delete-account` | `settings/delete-account` (new) | deletion flow |
| category management (implied by merge) | `settings/categories` (new) | merge, owner-only |
| store-required public pages | web `(public)/privacy`, `/terms`, `/delete-account` | public URLs |
| `/couple/goals`, `/couple/review`, `/couple/wallets` | `couple/*` (new) | couple views |
| `/couple/loans` | `couple/loans` (new) | loans |
| `/kalkulator-kpr`, `/kalkulator-budget-50-30-20` | web `(public)/kalkulator-*` | public pages |
| `/install` | web `(public)/install` | PWA instructions |
| `/subscriptions`, `/settings/billing`, `/business/*`, `/admin` | none | excluded |

Both mobile and web implement every in-app destination; public pages exist on web only.

### 7.3 Components

Reuse `@gorhom/bottom-sheet`, existing keypad, chart, and sheet primitives. Add: avatar picker, loan card, statement card, terminal picker, duplicate suggestion row, merge dialog, legal page shell. No new UI library.

## 8. Phases and acceptance

| Phase | Content | Acceptance |
| --- | --- | --- |
| P0 | Branch, baseline `pnpm turbo typecheck lint test`, token package, fonts, ADR updates | Baseline green; tokens exported and documented |
| P1 | Migration 007, RLS rewrite, invites, members screen, tests | Role tests pass; child/viewer references removed; no orphan policies |
| P2 | Migration 008, core engines (loans, statements, merge, duplicate signature, KPR, avatar), unit tests | New engines have deterministic tests; migrations apply cleanly; KPR and 50/30/20 outputs equal captured SAVVR vectors |
| P3 | Mobile screens: profile, streak, couple, legal, delete account; reskin existing screens | Every new screen has loading, empty, and error states; typecheck/lint/test pass |
| P4 | Web: parity screens, public calculators, install page | `pnpm --filter @kirafin/web build` passes; calculator vectors match |
| P5 | QA: RLS suite, accessibility, light/dark, `id`/`en`, APK workflow | CI APK artifact produced; device checklist executed |

No subscription or business route, component, table, or string may ship.

## 9. Verification

- `pnpm turbo typecheck`
- `pnpm turbo lint`
- `pnpm turbo test`
- Supabase migration apply plus RLS isolation tests for owner/member, run by a GitHub Actions PostgreSQL service job (a test job, not a release pipeline; no Docker on the device)
- Formula parity suite: `packages/core` KPR and 50/30/20 outputs against `savvr-vectors` fixtures
- `pnpm --filter @kirafin/web build`
- GitHub Actions `android-apk.yml` artifact
- Manual device checklist: PIN, notifications, OCR, share intent, widget, NFC, offline sync, deletion

## 10. Risks

| Risk | Mitigation |
| --- | --- |
| Role migration destroys child/viewer behavior | Explicit ADR update, migration test with fixture rows, owner sign-off |
| Reskin breaks existing visual tests or accessibility | Token-only change first, screen-by-screen; contrast tests |
| Calculator capture blocked by login or native shell | Local SPA headless first, owner screenshots second, wireless adb third |
| SAVVR behavior inferred from minified code is incomplete | Label inference, keep parity checklist, verify against the running app only with owner permission |
| Scope creep toward Business or subscription | Non-goals enforced in review and checklist |

## 11. Decided defaults

| Item | Decision |
| --- | --- |
| Reference access for per-screen parity | Owner authorized running the app; capture starts with the local SPA in headless Chromium, then owner screenshots, then wireless adb |
| Reskin scope | New tokens on every screen; layout parity only on the mapped SAVVR surfaces; other Kirafin screens keep their structure |
| Owner uniqueness | Exactly one owner; extra admins demote to member, earliest admin kept |
| Couple loan ledger semantics | Tracking-only: no wallet balance change, optional linked transaction, excluded from net worth and health score; external debts stay in `debts_receivables` |
| Money formulas | SAVVR-exact for the KPR and 50/30/20 calculators, verified by captured vectors; other money displays follow Kirafin conventions unless SAVVR exposes a deterministic output |
| Articles | Excluded: no hub, no tables, no seed content |
| Avatar style | Emoji plus color, generated locally |
| `ms` locale | Deferred until `id`/`en` parity is complete |
| Couple loan approval | Simple lender-created record, borrower notified, no two-party approval |
| Statement payment source | User selects a bank wallet; system writes a transfer |

## 12. Out of scope

Business module, subscriptions, billing, paywalls, credits, coins, SAVVR code and assets, SAVVR backend, audit log, double-entry, Open Banking, iOS release.
