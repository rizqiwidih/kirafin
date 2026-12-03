# Kirafin

Kirafin is an open-source personal, couple, and family finance manager built as an offline-first monorepo with React Native (Expo), Next.js, and Supabase. It combines fast manual entry, Android bank and e-wallet notification parsing, flexible budgeting, cashflow forecasting, asset tracking, and an optional OpenAI-compatible AI assistant named Kira.

License: MIT

## Core Capabilities

- **Fast transaction logging:** built-in calculator keypad, last-category shortcuts, recurring transactions, split transactions, split bills (auto-creating receivables), quick balance reconciliation, and automatic internal transfer detection.
- **Personal, couple, and family workspaces:** join and switch between multiple workspaces (personal, couple, or family) with role-based access (`admin`, `co_admin`, `child`, `viewer`). All wallets inside a workspace are shared by default; the `child` role is restricted to specific wallets assigned by the workspace admin.
- **Android bank and e-wallet notification parser:** parses notifications locally on Android for BCA, Mandiri, BRI, BNI, BSI, Jago, SeaBank, Blu, GoPay, OVO, DANA, ShopeePay, LinkAja, plus user-defined custom regex rules. Toggleable in Settings with a choice between Auto-Save (with Undo badge) and Draft Confirmation Queue.
- **Bring-Your-Own OpenAI-compatible AI (Kira):** workspace admins configure any custom Base URL, API key (encrypted at rest in Supabase and invoked through a Supabase Edge Function proxy), and one primary model via dynamic `/models` discovery or manual model ID input. Includes on-device OCR (ML Kit) and local speech-to-text fallbacks, plus a toggleable AI Privacy Mode.
- **Budgeting and planning:** 50/30/20 allocation, custom category budgets, daily Safe-to-Spend limit, custom payday cycles, early overspend alerts, cashflow forecasting until next payday, subscription and bill reminders, dynamic emergency fund calculation, and optional Zakat/charity/tax allocation pockets.
- **Multi-wallet, card customization, NFC e-money, investments, and multi-currency:** track cash, bank accounts, e-wallets, credit cards, PayLater, NFC contactless e-money cards (Mandiri e-money, BCA Flazz, BNI TapCash, BRI BRIZZI, JakCard, MegaCash, KMT Commuter), gold, silver, stocks, ETFs, mutual funds, bonds, crypto, and foreign currencies (IDR default) with free API rate updates, manual overrides, wallet groups, and local-only card photo/logo customization.
- **OS scheduled due-date reminders:** guided local notification reminders for recurring bills (H-1), budget 80% thresholds, and credit card/PayLater due dates (H-3) with lockscreen amount masking on by default.
- **Import and export:** import CSV, Excel (`.xlsx`), bank PDF e-statements, and transfer/QRIS screenshots shared via Android Share Intent; export CSV, `.xlsx`, printable PDF reports, and JSON snapshots.
- **Bilingual and customizable voice:** supports Indonesian and English (auto-detected from device locale or manually selected) with five selectable copy and AI personas (`silly`, `professional`, `formal_brief`, `casual_friendly`, `toxic`). Default home balance stays masked (`••••••`) until tapped.
- **Security:** email/password and Google Sign-In via Supabase Auth, mandatory 6-digit PIN and biometric lock on mobile, and Row Level Security (RLS) across all workspace tables.

## Repository Structure

```text
Kirafin/
├── apps/
│   ├── mobile/          # React Native (Expo) Android & iOS app
│   └── web/             # Next.js (App Router) companion web app / PWA
├── packages/
│   ├── core/            # Shared domain logic, math, parsers, i18n, AI client types
│   └── ui/              # Shared design tokens and WCAG-verified themes
├── supabase/            # SQL migrations, RLS policies, Edge Functions
├── docs/                # Product, architecture, design, QA, and ops specs
├── AGENTS.md            # Operating rules for AI coding agents
├── CHANGELOG.md         # Release history
├── CONTRIBUTING.md      # Contribution workflow and PR standards
├── README.md            # Project overview and documentation index
└── SECURITY.md          # Security architecture and vulnerability policy
```

## Documentation Index

### Root Repository Documents

- [README.md](./README.md): project overview and setup quickstart.
- [AGENTS.md](./AGENTS.md): engineering rules and Antigravity Android workflow for AI agents.
- [SECURITY.md](./SECURITY.md): authentication, encryption, RLS, AI proxy security, and disclosure policy.
- [CONTRIBUTING.md](./CONTRIBUTING.md): branching, commits, code reviews, and MIT open-source guidelines.
- [CHANGELOG.md](./CHANGELOG.md): Semantic Versioning history.

### Product and Planning (`docs/`)

- [docs/PRD.md](./docs/PRD.md): full product requirements, personas, workspace roles, and acceptance criteria.
- [docs/ROADMAP.md](./docs/ROADMAP.md): milestone-based delivery plan from core ledger to AI and companion web.
- [docs/TASKS.md](./docs/TASKS.md): granular, checkable engineering task breakdown per milestone.
- [docs/PROGRESS.md](./docs/PROGRESS.md): live progress tracker and cross-session memory context template.
- [docs/LESSONS.md](./docs/LESSONS.md): engineering lessons learned and known platform constraints.

### Architecture and Technical Specifications (`docs/`)

- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md): system topology, offline-first sync, Android native bridges, and AI gateway.
- [docs/FOLDER-STRUCTURE.md](./docs/FOLDER-STRUCTURE.md): monorepo layout and module boundaries.
- [docs/DATABASE.md](./docs/DATABASE.md): Supabase PostgreSQL schema, local SQLite/IndexedDB mirror, and RLS rules.
- [docs/API.md](./docs/API.md): Supabase PostgREST queries, Edge Functions, market rate APIs, and OpenAI-compatible client contract.
- [docs/STATE-MANAGEMENT.md](./docs/STATE-MANAGEMENT.md): Zustand, TanStack Query, local SQLite reactivity, and optimistic updates.
- [docs/ENV.md](./docs/ENV.md): environment variables, secrets management, and Antigravity Android setup.
- [docs/PROMPTS.md](./docs/PROMPTS.md): Kira system prompts, structured JSON parsing contracts, and safety guardrails.

### Design, Copywriting, and Standards (`docs/`)

- [docs/DESIGN-SYSTEM.md](./docs/DESIGN-SYSTEM.md): visual tokens, WCAG-verified light/dark palettes, typography, and motion rules.
- [docs/UI-SPEC.md](./docs/UI-SPEC.md): screen-by-screen functional and visual specification for mobile and web.
- [docs/USER-FLOW.md](./docs/USER-FLOW.md): end-to-end user journeys, edge cases, and recovery paths.
- [docs/COPYWRITING.md](./docs/COPYWRITING.md): bilingual (`id`/`en`) copy matrices across all five selectable tone personas.
- [docs/STYLE-GUIDE.md](./docs/STYLE-GUIDE.md): TypeScript, React Native, Next.js, SQL, comment hygiene, and formatting standards.

### Quality and Operations (`docs/`)

- [docs/TEST-PLAN.md](./docs/TEST-PLAN.md): strict testing strategy covering financial math, parsers, RLS, sync, and UI.
- [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md): free-tier hosting (Supabase, Vercel/Cloudflare) and automated GitHub Actions APK builds.

## Development Workflow

Kirafin is developed directly inside Antigravity Android (`aarch64`) for code authoring, type-checking, linting, unit tests, and web preview, while native Android APK compilation runs automatically through GitHub Actions CI/CD.

```bash
# 1. Install dependencies (Node.js 22+ and pnpm 10+)
pnpm install

# 2. Configure environment files (see docs/ENV.md)
cp apps/mobile/.env.example apps/mobile/.env
cp apps/web/.env.example apps/web/.env.local

# 3. Run strict tests and type checks across the monorepo
pnpm turbo typecheck lint test

# 4. Run the web companion locally
pnpm --filter @kirafin/web dev
```

To build a sideloadable Android `.apk`, push to GitHub and download the signed/debug artifact produced by the `android-apk.yml` GitHub Actions workflow (see [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)).

## License

Released under the [MIT License](https://opensource.org/licenses/MIT).
