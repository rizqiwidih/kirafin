# Contributing to Kirafin

Kirafin is an open-source project released under the **MIT License**. Currently developed collaboratively by the repository owner and AI coding agents, it is structured from day one so external contributors can add features, Indonesian/global bank notification rules, translations, and bug fixes cleanly.

## 1. Before You Start

1. Read [README.md](./README.md), [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), [docs/STYLE-GUIDE.md](./docs/STYLE-GUIDE.md), and [docs/TEST-PLAN.md](./docs/TEST-PLAN.md).
2. Check [docs/TASKS.md](./docs/TASKS.md) and open GitHub Issues so you do not duplicate ongoing work.
3. For major architectural changes, open a GitHub Issue or Discussion proposing the change before writing code.

## 2. Branching & Workflow

- `main`: always deployable; protected by CI (`ci.yml`).
- Feature branches: `feat/<short-name>` (for example `feat/bca-qris-parser`)
- Fix branches: `fix/<short-name>`
- Documentation branches: `docs/<short-name>`

### Commit Message Format

Follow **Conventional Commits**:

- `feat(core): add SeaBank QRIS notification rule`
- `fix(mobile): prevent double-submit on quick keypad`
- `test(core): add leap-year payday cycle boundary tests`
- `docs(readme): clarify GitHub Actions APK download steps`

## 3. Running Checks Locally

```bash
pnpm install
pnpm turbo lint
pnpm turbo typecheck
pnpm turbo test
```

All Pull Requests must pass `lint`, `typecheck`, `test`, and `apps/web` build with zero warnings/errors.

## 4. Common Open-Source Contributions

### Adding a New Bank or E-Wallet Notification Rule

1. Add the anonymized real notification sample (strip personal names, account numbers, and reference IDs!) to `packages/core/tests/parsers/notifications/fixtures/`.
2. Add the default rule entry in `packages/core/src/parsers/notifications/presets.ts` and `supabase/seed.sql`.
3. Add positive (debit/credit/transfer) AND negative (promo/OTP notifications that must be ignored) Vitest assertions.

### Improving Translations or Tone Personas

1. Edit the corresponding keys in `packages/core/src/i18n/id/` and `packages/core/src/i18n/en/` across all 5 tone personas (`silly`, `professional`, `formal_brief`, `casual_friendly`, `toxic`).
2. Follow [docs/COPYWRITING.md](./docs/COPYWRITING.md): zero em dashes, zero AI buzzwords, zero decorative emojis, and strictly zero hate speech or ethnic/religious/racial (SARA) content in any persona.
3. Run `pnpm --filter @kirafin/core test i18n` to verify 100% key parity across all 10 variants.

## 5. Pull Request Checklist

- [ ] Scope is focused and atomic.
- [ ] All monetary calculations use integer minor units (`amount_minor`), zero floating-point math.
- [ ] New database tables/columns include Supabase migrations, RLS policies, Drizzle + Dexie schema updates, and RLS tests.
- [ ] UI changes verified in both Light Mode and Dark Mode, WCAG AA contrast preserved, and Loading/Empty/Error states included.
- [ ] Unit tests added or updated, and `pnpm turbo lint typecheck test` passes cleanly.
- [ ] `CHANGELOG.md` updated under `[Unreleased]` for user-visible changes.

## 6. Community Conduct

Be constructive, direct, and respectful in Issues, Pull Requests, and reviews. Harassment, discrimination, or hate speech is not tolerated in the community or inside application copy.

## 7. Licensing

By submitting a Pull Request, you agree that your contributions will be licensed under the repository's **MIT License**.
