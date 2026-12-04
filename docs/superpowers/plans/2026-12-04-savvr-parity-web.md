# SAVVR Parity Web Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship SAVVR-exact public calculators and the public pages the store requires, on the Kirafin web companion.

**Architecture:** Calculator math lands in `packages/core` with fixtures captured from the public SAVVR pages, so mobile and web share one implementation. Next.js public routes import the engine and render original Kirafin copy. Public legal, install, and deletion-request pages live in a `(public)` route group without auth.

**Tech Stack:** TypeScript, Next.js App Router, Tailwind, Vitest, Playwright, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-04-savvr-parity-design.md`

## Global Constraints

- Exact output means equality with the captured vectors, including rounding and displayed grouping.
- Vectors keep their capture metadata: clock, route, inputs, outputs, screenshot.
- No SAVVR page copy, layout markup, or CSS is reused; only numbers and behavior.
- Public routes render without authentication and without the app shell.
- No subscription, billing, or business route may appear.
- Run installs and builds in the executable workdir, not `/storage/emulated/0`.

## Review Focus

- A rate with decimals (`3,75%`) and a non-round tenor: output must match the vector, not a rounded approximation.
- Payday day 1 while today is the 1st: remaining days must not be zero or negative.
- A statement or calculation crossing a month-end: dates clamp instead of overflowing.
- Public pages opened logged out: no redirect to `/auth`, no protected query.
- Calculator input formatted with dots (`850.000.000`): parsing must strip separators and reject letters.

---

### Task 1: KPR engine with SAVVR vectors

**Files:**
- Create: `packages/core/src/planning/kpr.ts`
- Modify: `packages/core/src/index.ts`
- Create: `packages/core/tests/kpr.test.ts`
- Create: `packages/core/tests/fixtures/savvr-vectors/kpr-anuitas-20y.json`
- Create: `packages/core/tests/fixtures/savvr-vectors/kpr-anuitas-15y.json`

**Interfaces:**
- Produces: `KprInput = { priceMinor: number; downPaymentMinor: number; tenorYears: number; scheme: 'annuity' | 'flat'; fixYears: number; fixRateBps: number; floatingRateBps: number }`; `KprResult = { firstInstallmentMinor: number; installmentAfterFixMinor: number; principalMinor: number; totalInterestMinor: number; totalPaymentMinor: number; payoffYear: number; payoffMonth: number }`; `computeKpr(input: KprInput): KprResult`.

- [ ] **Step 1: Copy the captured vectors**

Copy `Projects/savvr-rea/vectors/kpr-anuitas-20y.json` and `kpr-anuitas-15y.json` unchanged; keep the `clock`, `inputs`, and `result_text` fields.

- [ ] **Step 2: Write the failing test**

```ts
it('matches the 20 year vector', () => {
  const r = computeKpr({ priceMinor: 850_000_000, downPaymentMinor: 170_000_000, tenorYears: 20, scheme: 'annuity', fixYears: 3, fixRateBps: 375, floatingRateBps: 1100 });
  expect(r.firstInstallmentMinor).toBe(4_031_641);
  expect(r.installmentAfterFixMinor).toBe(6_593_370);
  expect(r.principalMinor).toBe(680_000_000);
  expect(r.payoffYear).toBe(2046);
  expect(r.payoffMonth).toBe(12);
});

it('matches the 15 year vector', () => {
  const r = computeKpr({ priceMinor: 500_000_000, downPaymentMinor: 100_000_000, tenorYears: 15, scheme: 'annuity', fixYears: 5, fixRateBps: 500, floatingRateBps: 1200 });
  expect(r.firstInstallmentMinor).toBe(3_163_175);
  expect(r.installmentAfterFixMinor).toBe(4_278_711);
  expect(r.principalMinor).toBe(400_000_000);
  expect(r.payoffYear).toBe(2041);
  expect(r.payoffMonth).toBe(12);
});
```

SAVVR displays total interest and total paid only in rounded compact form (`Rp810,2 jt`, `Rp1,5 M`), so those fields are computed but not pinned by vector equality; the page test in Task 3 pins the visible strings if compact formatting is used.

- [ ] **Step 3: Implement `computeKpr`**

Annuitize the principal at `fixRateBps` for `fixYears * 12` months. At the fix boundary, recompute the payment from the remaining principal over the remaining months at `floatingRateBps`. Round each displayed installment half-up to whole rupiah minor units. Flat scheme accrues simple interest on the principal over the full tenor with equal principal payments. When `downPaymentMinor >= priceMinor`, return zeros without dividing by zero.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/core test -- kpr`
Expected: PASS for both vectors.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/planning/kpr.ts packages/core/src/index.ts packages/core/tests/kpr.test.ts packages/core/tests/fixtures/savvr-vectors
git commit -m "feat: add exact kpr engine with savvr vectors"
```

---

### Task 2: 50/30/20 calculator engine

**Files:**
- Create: `packages/core/src/budget/budgetSplit.ts`
- Modify: `packages/core/src/index.ts`
- Create: `packages/core/tests/budgetSplit.test.ts`
- Create: `packages/core/tests/fixtures/savvr-vectors/budget-8jt-25.json`
- Create: `packages/core/tests/fixtures/savvr-vectors/budget-12500-1.json`

**Interfaces:**
- Produces: `computeBudgetSplit(input: { incomeMinor: number; paydayDay: number; today: string; timeZone?: string }): { needsMinor: number; wantsMinor: number; savingsMinor: number; dailySafeMinor: number; daysUntilPayday: number }`.

- [ ] **Step 1: Copy the vectors and write the failing test**

```ts
it('matches the 8 juta vector', () => {
  const r = computeBudgetSplit({ incomeMinor: 8_000_000, paydayDay: 25, today: '2026-12-04' });
  expect(r).toEqual({ needsMinor: 4_000_000, wantsMinor: 2_400_000, savingsMinor: 1_600_000, dailySafeMinor: 304_761, daysUntilPayday: 21 });
});

it('matches the 12,5 juta vector', () => {
  const r = computeBudgetSplit({ incomeMinor: 12_500_000, paydayDay: 1, today: '2026-12-04' });
  expect(r).toEqual({ needsMinor: 6_250_000, wantsMinor: 3_750_000, savingsMinor: 2_500_000, dailySafeMinor: 357_142, daysUntilPayday: 28 });
});

it('counts a full month when today is payday', () => {
  const r = computeBudgetSplit({ incomeMinor: 8_000_000, paydayDay: 4, today: '2026-12-04' });
  expect(r.daysUntilPayday).toBe(31);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/core test -- budgetSplit`
Expected: FAIL.

- [ ] **Step 3: Implement the split**

`needs = floor(income * 50 / 100)`, `wants = floor(income * 30 / 100)`, `savings = income - needs - wants`. `daysUntilPayday` is the whole-day difference from `today` to the next payday date in `Asia/Jakarta`; when today is payday, use the next month. `dailySafe = floor((needs + wants) / daysUntilPayday)`, matching SAVVR's truncation (6,400,000 / 21 = 304,761). Clamp to zero when days are zero.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/core test -- budgetSplit`
Expected: PASS for both vectors.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/budget/budgetSplit.ts packages/core/src/index.ts packages/core/tests/budgetSplit.test.ts packages/core/tests/fixtures/savvr-vectors
git commit -m "feat: add exact 50/30/20 calculator engine"
```

---

### Task 3: Public KPR page

**Files:**
- Create: `apps/web/src/app/(public)/kalkulator-kpr/page.tsx`
- Create: `apps/web/src/app/(public)/layout.tsx`
- Create: `apps/web/tests/kalkulatorKpr.test.tsx`

**Interfaces:**
- Consumes: `computeKpr`, `formatMoney`.
- Produces: route `/kalkulator-kpr` rendering price, down payment, tenor, scheme, rates, and results.

- [ ] **Step 1: Write the failing test**

Render the page, type `850.000.000` and `170.000.000`, keep defaults, and assert the DOM shows `Rp4.031.641`, `Rp6.593.370`, and `Des 2046`; typing `abc` in the price field shows an inline validation message instead of a crash.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/web test -- kalkulatorKpr`
Expected: FAIL with route not found.

- [ ] **Step 3: Implement the page**

Original copy and layout. Inputs accept dotted and plain digits; invalid input shows an inline error, never a crash. Results are a table with installments, principal, interest, total, and payoff date. Include a link to the 50/30/20 calculator and the app.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/web test -- kalkulatorKpr`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/(public) apps/web/tests/kalkulatorKpr.test.tsx
git commit -m "feat: add public kpr calculator"
```

---

### Task 4: Public 50/30/20 page

**Files:**
- Create: `apps/web/src/app/(public)/kalkulator-budget-50-30-20/page.tsx`
- Create: `apps/web/tests/kalkulatorBudget.test.tsx`

**Interfaces:**
- Consumes: `computeBudgetSplit`.
- Produces: route `/kalkulator-budget-50-30-20` with income, payday day, three buckets, and daily safe spend.

- [ ] **Step 1: Write the failing test**

With a fixed clock at 2026-12-04, income `8.000.000`, payday `25`, assert `Rp4.000.000`, `Rp2.400.000`, `Rp1.600.000`, `Rp304.761`, and `21 hari`.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/web test -- kalkulatorBudget`
Expected: FAIL.

- [ ] **Step 3: Implement the page**

Original copy, same input behavior as Task 3, and an explanation of the formula in Kirafin's own words.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/web test -- kalkulatorBudget`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/(public) apps/web/tests/kalkulatorBudget.test.tsx
git commit -m "feat: add public 50/30/20 calculator"
```

---

### Task 5: Public install, deletion, and legal pages

**Files:**
- Create: `apps/web/src/app/(public)/install/page.tsx`
- Create: `apps/web/src/app/(public)/delete-account/page.tsx`
- Modify: `apps/web/src/app/(public)/privacy/page.tsx`
- Modify: `apps/web/src/app/(public)/terms/page.tsx`
- Create: `apps/web/tests/publicPages.test.tsx`

**Interfaces:**
- Produces: four unauthenticated routes; the deletion page explains the in-app path and names the support contact.

- [ ] **Step 1: Write the failing test**

Assert each route renders its heading without redirecting to `/auth`, the deletion page links to the Settings instructions, and no page contains an em dash or a subscription CTA.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/web test -- publicPages`
Expected: FAIL.

- [ ] **Step 3: Implement the pages**

Install: steps for adding the PWA and the Android APK source. Deletion: what is deleted, how to delete in the app, and the support contact for a request when access is lost. Legal: reuse the original legal copy from the features plan.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/web test -- publicPages` and `pnpm --filter @kirafin/web build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/(public) apps/web/tests/publicPages.test.tsx
git commit -m "feat: add public install deletion and legal pages"
```
