# SAVVR Parity Design System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Kirafin's visual language with SAVVR's tokens and typography, then apply it to the mapped screens without changing behavior.

**Architecture:** `packages/ui` holds the only source of color, type, radius, and spacing values. Mobile loads Space Grotesk through `expo-font`; web loads it through `next/font`. Screens consume tokens, never hex values. Shared sheet and currency components reskin once so every screen inherits the change.

**Tech Stack:** React Native, Expo, Next.js, TypeScript, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-savvr-parity-design.md`

## Global Constraints

- Tokens only: no hex color, font family, or radius literal in a screen file.
- Palette: canvas `#F5F5F5` light / `#0D0D0D` dark, ink `#121212` / `#FFFFFF`, accent `#D4FF00` on `#121212`, positive `#157A41`, negative `#C42F36`, warning `#E59A00`, line `#ECECEC` / `#333333`.
- Typography: Space Grotesk 400/500/600/700, tabular numbers on every amount.
- Radii: pill `999`, sheet `30`, card `20`, control `14`, chip `9`.
- Light mode is the default presentation; dark mode keeps WCAG AA.
- Every screen keeps Loading, Empty, Error states; balance masked by default.
- No SAVVR asset or copy is copied; only the visual system values.
- Run installs and builds in the executable workdir, not `/storage/emulated/0`.

## Review Focus

- Accent text on a light accent button (`#121212` on `#D4FF00`): must stay >= 4.5:1 in both themes.
- Amounts with long values on a 320 px viewport: tabular digits must not wrap or clip.
- Bottom sheet with the keyboard open: the drag handle and fields stay visible at 30 px radius.
- A screen opened before fonts load: no layout shift that moves the primary action below the fold.
- Screen-reader labels after reskin: every icon-only control keeps its accessible name.

---

### Task 1: Color tokens and themes

**Files:**
- Modify: `packages/ui/src/tokens/colors.ts`
- Modify: `packages/ui/src/themes/dark.ts`
- Modify: `packages/ui/src/themes/light.ts`
- Modify: `packages/ui/tests/tokens.test.ts`

**Interfaces:**
- Consumes: `KirafinColorTokens` with existing keys `bg`, `surface`, `surfaceElevated`, `textPrimary`, `textSecondary`, `textMuted`, `accent`, `onAccent`, `income`, `expense`, `warning`, `borderControl`, `borderSubtle`, `avatarBg`, `avatarText`, `sheetBg`, `sheetSurface`, `sheetHandle`, `sheetTextPrimary`, `sheetTextSecondary`, `sheetAccentText`, `sheetBorder`, `autoCaptureDot`.
- Produces: the same interface with SAVVR values; `getThemeTokens(theme)` unchanged; `contrastRatio(foreground: string, background: string): number` exported for tests.

- [ ] **Step 1: Write the failing test**

Append to `packages/ui/tests/tokens.test.ts`:

```ts
it('uses the SAVVR palette', () => {
  const light = getThemeTokens('light');
  const dark = getThemeTokens('dark');
  expect(light.bg).toBe('#F5F5F5');
  expect(dark.bg).toBe('#0D0D0D');
  expect(light.accent).toBe('#D4FF00');
  expect(dark.accent).toBe('#D4FF00');
  expect(light.onAccent).toBe('#121212');
  expect(light.textPrimary).toBe('#121212');
  expect(dark.textPrimary).toBe('#FFFFFF');
});

it('keeps accent text readable', () => {
  for (const theme of ['light', 'dark'] as const) {
    const t = getThemeTokens(theme);
    expect(contrastRatio(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5);
  }
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/ui test -- tokens.test.ts`
Expected: FAIL on `#0E110E` vs `#F5F5F5`.

- [ ] **Step 3: Update the values**

Set light: `bg #F5F5F5`, `surface #FFFFFF`, `surfaceElevated #F2F2F2`, `textPrimary #121212`, `textSecondary #525852`, `textMuted #6B6B6B`, `borderSubtle #ECECEC`, `borderControl #D4D4D8`, `sheetBg #FFFFFF`, `sheetSurface #F2F2F2`, `sheetHandle #D4D4D8`, `sheetBorder #ECECEC`, `avatarBg #7A9A1E`, `avatarText #FFFFFF`, `autoCaptureDot #157A41`. Dark: `bg #0D0D0D`, `surface #1C1C1C`, `surfaceElevated #262626`, `textPrimary #FFFFFF`, `textSecondary #A0A0A0`, `textMuted #6B6B6B`, `borderSubtle #333333`, `borderControl #4A4A4A`, `sheetBg #FFFFFF`, `sheetSurface #F2F2F2`. Keep `accent #D4FF00`, `onAccent #121212`, `income #157A41` light / `#3CC77A` dark, `expense #C42F36` light / `#FF6B70` dark, `warning #E59A00` light / `#FBBF24` dark.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/ui test -- tokens.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src/tokens/colors.ts packages/ui/src/themes packages/ui/tests/tokens.test.ts
git commit -m "feat(ui): adopt savvr color tokens"
```

---

### Task 2: Typography and radii

**Files:**
- Modify: `packages/ui/src/tokens/typography.ts`
- Modify: `packages/ui/src/tokens/radii.ts`
- Modify: `packages/ui/tests/tokens.test.ts`

**Interfaces:**
- Produces: `FONT_FAMILY = 'Space Grotesk'`; radii `{ pill: 999, sheet: 30, card: 20, control: 14, chip: 9 }` under the names the file already exports.

- [ ] **Step 1: Write the failing test**

```ts
it('uses Space Grotesk and SAVVR radii', () => {
  expect(FONT_FAMILY).toBe('Space Grotesk');
  expect(radii.sheet).toBe(30);
  expect(radii.card).toBe(20);
  expect(radii.pill).toBe(999);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/ui test -- tokens.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the constants**

Rename the exported family constant to `FONT_FAMILY` and export it from `packages/ui/src/index.ts`. Update the radii values. Keep the existing scale names; only change the values.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/ui test -- tokens.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/ui
git commit -m "feat(ui): adopt space grotesk and savvr radii"
```

---

### Task 3: Font loading on mobile and web

**Files:**
- Modify: `apps/mobile/app/_layout.tsx`
- Modify: `apps/mobile/package.json`
- Modify: `apps/web/src/app/layout.tsx`
- Modify: `apps/web/src/app/globals.css`

**Interfaces:**
- Consumes: `FONT_FAMILY` from `@kirafin/ui`.
- Produces: mobile loads `SpaceGrotesk_400Regular`, `_500Medium`, `_600SemiBold`, `_700Bold` and maps them to `Space Grotesk`; web exposes `--font-space-grotesk` and applies it to `body`.

- [ ] **Step 1: Write the failing test**

Add to `apps/web/tests` a DOM assertion that `getComputedStyle(document.body).fontFamily` contains `Space Grotesk` after the layout renders. If the web test harness cannot load fonts, assert the CSS variable exists on `document.documentElement`.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/web test -- font`
Expected: FAIL.

- [ ] **Step 3: Implement loading**

Add `@expo-google-fonts/space-grotesk` to `apps/mobile/package.json`; replace the Plus Jakarta imports and `useFonts` keys in `app/_layout.tsx`. In Next, `import { Space_Grotesk } from 'next/font/google'` with `variable: '--font-space-grotesk'`, add the class to `<body>`, and set `font-family: var(--font-space-grotesk)` in `globals.css`.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/web test -- font` and `pnpm turbo typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/app/_layout.tsx apps/mobile/package.json apps/web/src/app/layout.tsx apps/web/src/app/globals.css
git commit -m "feat: load space grotesk on mobile and web"
```

---

### Task 4: Shared sheet, currency, and state components

**Files:**
- Modify: `apps/mobile/src/components/WhiteBottomSheet.tsx`
- Modify: `apps/mobile/src/components/DockableWhiteSheet.tsx`
- Modify: `apps/mobile/src/components/NestedCurrencyText.tsx`
- Modify: `apps/mobile/src/components/StateViews.tsx`
- Create: `apps/mobile/tests/components.test.tsx`

**Interfaces:**
- Consumes: `getThemeTokens`, `FONT_FAMILY`, `radii`.
- Produces: sheet radius 30 and handle color `sheetHandle`; currency text uses `fontVariant: ['tabular-nums']` and `FONT_FAMILY`; state views use the new muted and border tokens.

- [ ] **Step 1: Write the failing test**

Render `NestedCurrencyText` with `amountMinor: 123456789` and assert the style includes `fontVariant` containing `tabular-nums` and `fontFamily === FONT_FAMILY`; render it at width 320 with `amountMinor: 123456789012345` and assert `numberOfLines === 1` and `adjustsFontSizeToFit === true`. Render `WhiteBottomSheet` and assert `borderTopLeftRadius === 30`, the handle background equals `tokens.sheetHandle`, and `keyboardBlurBehavior === 'restore'`.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/mobile test -- components`
Expected: FAIL.

- [ ] **Step 3: Implement the component reskin**

Replace literals with tokens and the family constant. Do not change props.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/mobile test -- components`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/src/components apps/mobile/tests/components.test.tsx
git commit -m "feat: reskin shared sheet and currency components"
```

---

### Task 5: App shell and navigation

**Files:**
- Modify: `apps/mobile/app/(tabs)/_layout.tsx`
- Modify: `apps/mobile/app/(tabs)/menu.tsx`
- Modify: `apps/web/src/app/layout.tsx`
- Modify: `apps/web/src/app/globals.css`

**Interfaces:**
- Produces: 64 px tab bar, pill FAB, owner/member gating preserved, no font or color literals.

- [ ] **Step 1: Write the failing test**

Extract `tabBarStyle(tokens)` into `apps/mobile/src/navigation/style.ts` and assert height 64, background `tokens.surface`, border `tokens.borderSubtle`, and active tint `tokens.accent` with `tokens.onAccent` label.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/mobile test -- navigation`
Expected: FAIL.

- [ ] **Step 3: Implement the shell**

Update the tab bar, header, and FAB; keep routes and role guards. Update the web sidebar background, active item, and focus ring tokens.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/mobile test -- navigation`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/app/(tabs) apps/mobile/src/navigation apps/web/src/app
git commit -m "feat: reskin navigation shell"
```

---

### Task 6: Dashboard and wallet screens

**Files:**
- Modify: `apps/mobile/app/(tabs)/index.tsx`
- Modify: `apps/mobile/app/(tabs)/wallets.tsx`
- Modify: `apps/mobile/app/wallets/add.tsx`
- Modify: `apps/mobile/src/components/WalletCardPreview.tsx`
- Modify: `apps/web/src/app/page.tsx`
- Modify: `apps/web/src/app/wallets/page.tsx`

**Interfaces:**
- Produces: parity layout for hero balance, quick actions, wallet groups, and card stack; behavior unchanged.

- [ ] **Step 1: Write the failing test**

Render the dashboard with mocked data and assert the hero card order: balance, safe-to-spend, quick actions. Assert the wallet screen groups appear in the order `Cash & Bank`, `E-Wallets`, `Credit Cards & PayLater`, `E-Money Cards`, matching the spec.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/mobile test -- dashboard wallets`
Expected: FAIL.

- [ ] **Step 3: Implement the layout changes**

Apply token-driven styles, SAVVR spacing, and the specified section order. Keep every existing action and state.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/mobile test -- dashboard wallets`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/app apps/mobile/src/components/WalletCardPreview.tsx apps/web/src/app
git commit -m "feat: reskin dashboard and wallets"
```

---

### Task 7: Transactions, budget, reports, settings, and AI

**Files:**
- Modify: `apps/mobile/app/(tabs)/transactions.tsx`
- Modify: `apps/mobile/app/(tabs)/budget.tsx`
- Modify: `apps/mobile/app/reports/index.tsx`
- Modify: `apps/mobile/app/settings/index.tsx`
- Modify: `apps/mobile/app/ai/chat.tsx`
- Modify: `apps/web/src/app/transactions/page.tsx`
- Modify: `apps/web/src/app/budget/page.tsx`
- Modify: `apps/web/src/app/reports/page.tsx`
- Modify: `apps/web/src/app/ai/page.tsx`

**Interfaces:**
- Produces: the remaining mapped screens on the new tokens; no behavior change.

- [ ] **Step 1: Write the failing test**

Assert the budget overview renders three bars in `Needs`, `Wants`, `Savings` order and that each bar uses `tokens.income` when under target and `tokens.warning` at or above 80%.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/mobile test -- budget`
Expected: FAIL.

- [ ] **Step 3: Implement the reskin**

Replace literals with tokens and SAVVR spacing across the listed screens. Keep charts, filters, and state handling.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/mobile test -- budget` and `pnpm turbo typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/app apps/web/src/app
git commit -m "feat: reskin remaining mapped screens"
```

---

### Task 8: Visual proof and accessibility gate

**Files:**
- Create: `scripts/screenshots.mjs`
- Create: `apps/web/tests/contrast.test.ts`
- Modify: `package.json` (script `screenshots`)

**Interfaces:**
- Consumes: running web app on `http://127.0.0.1:3000`.
- Produces: PNGs per mapped route under `artifacts/screens/` and a contrast test over every token pair used by text.

- [ ] **Step 1: Write the failing test**

`contrast.test.ts` iterates token pairs (`textPrimary` on `bg`, `textSecondary` on `surface`, `onAccent` on `accent`, `income` on `surface`, `expense` on `surface`, `warning` on `surface`) in both themes and fails below 4.5:1 for normal text or 3:1 for large text.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm --filter @kirafin/web test -- contrast`
Expected: FAIL for at least one dark pair.

- [ ] **Step 3: Fix the failing token pair and add the screenshot script**

The script opens each mapped route at 390x844 and 1280x800, waits for network idle, and writes a PNG. It does not assert pixels; it is evidence for review.

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm --filter @kirafin/web test -- contrast` and `pnpm screenshots`
Expected: PASS and PNG files exist.

- [ ] **Step 5: Commit**

```bash
git add scripts/screenshots.mjs apps/web/tests/contrast.test.ts package.json
git commit -m "test: add contrast gate and screenshot evidence"
```
