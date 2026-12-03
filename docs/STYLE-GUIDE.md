# Coding Style Guide: Kirafin

## 1. Language & Toolchain Standards

- **TypeScript strict mode everywhere:** `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `noImplicitOverride: true`. Zero `any` in application code (use `unknown` + Zod narrowing).
- **Formatter & Linter:** **Biome** (`biome.json` at repo root) handles both formatting (2 spaces, single quotes, trailing commas, 100-char line width, semicolons) and linting across all workspaces.
- **Documentation & Code Comments Language:** Full English across code, comments, commit messages, and documentation. Indonesian strings live strictly inside `packages/core/src/i18n/id/` and built-in Indonesian bank notification parser test fixtures.

## 2. Naming Conventions

| Artifact                  | Convention                                        | Example                                             |
| ------------------------- | ------------------------------------------------- | --------------------------------------------------- |
| Directories & route files | `kebab-case`                                      | `quick-add/`, `split-bill.tsx`, `ai-proxy/`         |
| React components          | `PascalCase`                                      | `SafeToSpendCard.tsx`, `CalculatorKeypad.tsx`       |
| Hooks                     | `camelCase` prefixed `use`                        | `useWorkspaceSync.ts`, `useLocalOcr.ts`             |
| Pure domain functions     | `camelCase` verb-first                            | `calculateSafeToSpend()`, `matchInternalTransfer()` |
| Zod schemas & types       | `PascalCase` (`Schema` suffix for runtime schema) | `TransactionSchema`, `type Transaction`             |
| SQL tables & columns      | `snake_case`, plural tables                       | `bills_subscriptions`, `amount_minor`               |
| Constants & env keys      | `UPPER_SNAKE_CASE`                                | `DEFAULT_PAYDAY_DAY`, `EXPO_PUBLIC_SUPABASE_URL`    |

## 3. Financial Math Safety Rules

1. **Integer minor units only:** never pass floating-point decimals into balance, budget, or split calculations. Use `amountMinor: number` (safe integer checked via `Number.isSafeInteger`, or `bigint` for aggregate net worth exceeding `2^53 - 1`).
2. **Explicit rounding mode:** every division (split bill, Safe-to-Spend daily divisor, FX conversion, Zakat basis points) calls a documented helper in `packages/core/src/math/rounding.ts` (`divideHalfUp`, `allocateExactShares`).
3. **Remainder allocation on splits:** splitting `Rp100.000` among 3 people must sum exactly to `Rp100.000` (`33.334 + 33.333 + 33.333`), never losing or inventing 1 unit.
4. **Timezone-safe dates:** store timestamps in UTC ISO-8601 (`occurred_at`), and compute payday cycles / financial calendar days in the workspace's local date (`YYYY-MM-DD`) so midnight transactions never jump days.

## 4. React, React Native & Next.js Component Rules

- Prefer small, composable functional components; extract domain calculations into `packages/core` rather than embedding math in `useEffect` or JSX.
- Always render explicit **Loading**, **Empty**, and **Error** views for every data-backed component.
- On web (`apps/web`), use native semantic HTML (`<button type="button">`, `<a href>`, `<label htmlFor>`, `<main>`, `<nav>`) rather than clickable `<div>` elements.
- Never patch CSS or source files with external regex/string-replacement scripts; edit source cleanly.
- Never hardcode hex colors inside screens; import semantic tokens from `@kirafin/ui`.

## 5. Code Comment Hygiene

Comments must earn their place by explaining something the code itself cannot express: business constraints, rounding assumptions, Android OEM quirks, security invariants, or protocol edge cases.

- **Keep comments short:** 1 line preferred, 2 lines maximum when a second distinct fact is needed. Sentence case, natural developer tone.
- **Allowed and encouraged:**

  ```ts
  // BI-FAST transfers often post a separate Rp2.500 fee within 60 seconds of debit.
  const TRANSFER_FEE_TOLERANCE_MINOR = 6500;
  ```
- **Forbidden:**
  - Decorative banners (`// ============ HELPERS ============`)
  - Restating obvious code (`// Increment counter` above `count++`)
  - Step-by-step workflow narration (`// Step 1: validate input`)
  - Generic labels (`// Main logic`, `// Helper function`)
  - Vague TODOs (`// TODO: improve this` -> must specify exact action and context if kept)
  - Decorative emojis in comments (`// ✅ Done`)
  - Closing brace markers (`} // end if`)

## 6. SQL & Migration Standards

- Never edit an already-applied migration file. Add a new timestamped migration in `supabase/migrations/YYYYMMDDHHMMSS_description.sql`.
- Every new table migration must enable RLS (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`) and define explicit `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies in the same file.
- Include `CHECK` constraints for all positive amounts, percentages (`0..100`), and day ranges (`1..31`).

## 7. Git Commit & PR Conventions

Use **Conventional Commits**:

- `feat(core): add Indonesian slang amount parser for voice input`
- `fix(mobile): handle MIUI battery restriction warning on notification listener`
- `test(core): add remainder allocation tests for 3-way split bills`
- `docs(api): document vision-to-ocr fallback status codes`
- `chore(ci): cache gradle wrapper in android-apk workflow`

Keep commits atomic: one logical change plus its unit tests per commit.
