# Design System: Kirafin

## 1. Visual Direction and Liveliness Dials

Kirafin follows a clean, thumb-friendly personal finance visual direction inspired by SAVVR's modern charcoal dark mode and crisp light mode, built around rapid daily logging, scannable tabular numbers, and immediate balance privacy (`••••••` by default).

### Three Dials (Applied Consistently Across Mobile and Web)

| Dial       | Level              | What It Means for Kirafin                                                                                                                                                                                               |
| ---------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ENERGY** | **2 (Balanced)**   | Confident financial clarity: deep charcoal or clean off-white canvas paired with one decisive emerald brand accent and sharp semantic markers for cashflow direction.                                                   |
| **RHYTHM** | **2 (Balanced)**   | Predictable ledger lists and metric cards broken deliberately by the primary hero balance/Safe-to-Spend panel, alert strips, and the elevated center Quick-Add action.                                                  |
| **MOTION** | **2 (Purposeful)** | Fast, tactile transitions only: bottom-sheet spring reveals, keypad press feedback, balance mask crossfade, and progress bar fills. Zero endless pulse loops or floating decoration. Respects `prefers-reduced-motion`. |

### Written Rationale for Every Major Decision

- **Palette:** Deep charcoal (`#0F1215`) in Dark Mode avoids OLED pure-black harshness during nighttime budget checks, while warm off-white (`#F7F8FA`) in Light Mode reduces glare. Emerald (`#10B981` dark / `#047857` light) carries positive wealth momentum, coral-rose (`#FB7185` / `#BE123C`) flags outflows and overruns, and amber (`#FBBF24` / `#92400E`) marks approaching limits.
- **Typography:** **Plus Jakarta Sans** gives Indonesian and English labels warm geometric legibility without falling into generic Inter/Geist defaults. All monetary figures apply `tabular-nums` so columns of Rupiah and foreign currency align vertically down to the last digit.
- **Iconography:** **Phosphor Icons** (`regular` weight for inactive states, `fill` weight for active tabs and indicators) replaces generic thin-stroke icons and strictly excludes AI clichés (no sparkles, magic wands, orbs, or robots for Kira; use a clean chat/ledger glyph).
- **Spacing & Tap Targets:** 4px base grid with 16px screen margins on mobile and 24px gutters on desktop; every interactive control enforces a minimum 44x44px hit target with at least 8px spacing between adjacent buttons.
- **Elevation & Radius:** Flat bordered surfaces handle 90% of cards; drop shadows apply only to the central Quick-Add FAB and floating modal sheets so elevation communicates interactivity. Radii distinguish component roles (`8px` inputs/chips, `14px` cards, `20px` bottom sheets, `999px` circular FAB only).
- **Glassmorphism & Glow Caps:** Zero decorative glows anywhere. Optional subtle backdrop blur is capped to at most 1 element (the Quick-Add bottom sheet scrim overlay).

---

## 2. WCAG-Verified Color Palette (`packages/ui/src/themes/`)

All contrast pairings below were mathematically computed using the WCAG 2.x luminance formula. Normal text meets >= 4.5:1 (AA) and interactive non-text borders/rings meet >= 3.0:1 (WCAG 1.4.11).

### 2.1 Dark Theme Tokens (Default Pair with Light Mode Toggle)

| Token             | Hex       | Usage                                             | Verified Contrast                                                                |
| ----------------- | --------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| `bg`              | `#0F1215` | App canvas background                             | Base                                                                             |
| `surface`         | `#171C21` | Primary cards, bottom nav bar                     | Base elevated                                                                    |
| `surfaceElevated` | `#1F262D` | Modals, bottom sheets, keypad keys                | Base high                                                                        |
| `textPrimary`     | `#F3F5F7` | Headings, balances, primary values                | `17.19:1` on `bg`, `15.69:1` on `surface`, `13.99:1` on `surfaceElevated` (PASS) |
| `textSecondary`   | `#9CA7B4` | Dates, wallet names, subtitles                    | `7.69:1` on `bg`, `7.02:1` on `surface`, `6.26:1` on `surfaceElevated` (PASS)    |
| `textMuted`       | `#8D9AA8` | Helper labels, axis captions                      | `6.55:1` on `bg`, `5.33:1` on `surfaceElevated` (PASS)                           |
| `accent`          | `#10B981` | Primary CTA fill, active FAB                      | `7.10:1` with `onAccent` (`#071A13`) (PASS)                                      |
| `accentText`      | `#22D399` | Links, active tab label/icon, focus ring          | `8.86:1` on `surface` (PASS)                                                     |
| `onAccent`        | `#071A13` | Text/icon directly on `accent` fill               | `7.10:1` on `accent` (PASS)                                                      |
| `income`          | `#34D399` | Inflow amounts, on-track budget bar               | `8.92:1` on `surface` (PASS)                                                     |
| `expense`         | `#FB7185` | Outflow amounts, overspent alert, destructive CTA | `6.37:1` on `surface` (PASS)                                                     |
| `warning`         | `#FBBF24` | 80% budget warning, upcoming bill alert           | `10.27:1` on `surface` (PASS)                                                    |
| `borderControl`   | `#5E6E80` | Input borders, outlined buttons, checkboxes       | `3.60:1` on `bg`, `3.28:1` on `surface` (PASS 3:1)                               |
| `borderSubtle`    | `#262F38` | Non-interactive list dividers only                | Structural divider                                                               |

### 2.2 Light Theme Tokens

| Token             | Hex       | Usage                                       | Verified Contrast                                      |
| ----------------- | --------- | ------------------------------------------- | ------------------------------------------------------ |
| `bg`              | `#F7F8FA` | App canvas background                       | Base                                                   |
| `surface`         | `#FFFFFF` | Primary cards, bottom nav bar               | Base elevated                                          |
| `surfaceElevated` | `#EEF1F5` | Secondary panels, keypad keys, pills        | Base high                                              |
| `textPrimary`     | `#11161B` | Headings, balances, primary values          | `17.12:1` on `bg`, `18.19:1` on `surface` (PASS)       |
| `textSecondary`   | `#4B5663` | Dates, wallet names, subtitles              | `7.03:1` on `bg`, `7.47:1` on `surface` (PASS)         |
| `textMuted`       | `#566370` | Helper labels, axis captions                | `5.79:1` on `bg` (PASS)                                |
| `accent`          | `#047857` | Primary CTA fill, active FAB, focus ring    | `5.48:1` on `surface`, `5.48:1` with `onAccent` (PASS) |
| `accentText`      | `#047857` | Links, active tab label/icon                | `5.48:1` on `surface` (PASS)                           |
| `onAccent`        | `#FFFFFF` | Text/icon directly on `accent` fill         | `5.48:1` on `accent` (PASS)                            |
| `income`          | `#047857` | Inflow amounts, on-track status             | `5.48:1` on `surface` (PASS)                           |
| `expense`         | `#BE123C` | Outflow amounts, overspent alert            | `6.29:1` on `surface` (PASS)                           |
| `warning`         | `#92400E` | 80% budget warning, upcoming bill alert     | `7.09:1` on `surface` (PASS)                           |
| `borderControl`   | `#7D8896` | Input borders, outlined buttons, checkboxes | `3.39:1` on `bg`, `3.60:1` on `surface` (PASS 3:1)     |
| `borderSubtle`    | `#E2E7EE` | Non-interactive list dividers only          | Structural divider                                     |

### 2.3 Non-Color Redundancy Rule

Never communicate financial direction or status by color alone:

- Income displays `+` prefix plus upward arrow icon alongside `income` color.
- Expense displays `-` prefix plus downward arrow icon alongside `expense` color.
- Transfer displays bidirectional arrow icon plus `"Transfer"` label.
- Budget alerts pair `warning` / `expense` tones with explicit text (`"82% used"` or `"Over by Rp120.000"`).

---

## 3. Typography Scale

Primary font: **Plus Jakarta Sans** (`400`, `500`, `600`, `700`). Fallback stack: `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`.

| Token            | Mobile Size / Line Height | Desktop Size / Line Height | Weight | Numeric Rule                             |
| ---------------- | ------------------------- | -------------------------- | ------ | ---------------------------------------- |
| `displayBalance` | `32px / 38px`             | `36px / 44px`              | `700`  | `tabular-nums`, tight `-0.02em` tracking |
| `heading1`       | `22px / 28px`             | `26px / 34px`              | `700`  | Standard                                 |
| `heading2`       | `18px / 24px`             | `20px / 28px`              | `600`  | Standard                                 |
| `cardTitle`      | `15px / 20px`             | `16px / 22px`              | `600`  | Standard                                 |
| `body`           | `14px / 21px`             | `15px / 22px`              | `400`  | Standard                                 |
| `amountRow`      | `15px / 20px`             | `15px / 20px`              | `600`  | `tabular-nums` mandatory                 |
| `caption`        | `12px / 17px`             | `13px / 18px`              | `500`  | `tabular-nums` for dates/counts          |

All web font sizes scale cleanly up to 200% browser zoom without clipping (`overflow: hidden` never applied to text containers).

---

## 4. Spacing, Radii, and Responsive Breakpoints

### Spacing Scale

`4`, `8`, `12`, `16`, `20`, `24`, `32`, `40`, `48` (pixels / density-independent points).

### Border Radii

- `radiusSm`: `8px` (text inputs, filter chips, calculator buttons, badges)
- `radiusMd`: `14px` (cards, transaction group containers, wallet tiles)
- `radiusLg`: `20px` (bottom sheets, dialogs)
- `radiusFull`: `999px` (circular central Quick-Add FAB, circular avatars, eye toggle)

### Responsive Web Breakpoints (Three Distinct States)

- **Narrow (`< 640px`):** single-column stack, fixed Bottom Navigation Bar with safe-area bottom inset, bottom sheets for quick-add and filters, screen padding `16px`.
- **Medium (`640px` to `1024px`, tablet / small laptop):** collapsed icon-rail left sidebar (expandable via `aria-expanded` button), 2-column summary/card grid where content fits, screen padding `20px`.
- **Wide (`> 1024px`, desktop):** full expanded left sidebar (`240px` width) with workspace switcher at top, multi-column analytics + transaction table view, `max-width: 1280px` content container, screen padding `24px`.

---

## 5. Interaction, Accessibility, and Theme Parity

- **Both Light and Dark themes are first-class:** every component, chart series, focus ring, and modal is verified in both themes (`system`, `dark`, `light`).
- **Web pointer & keyboard semantics:**
  - Base CSS sets `cursor: pointer` on all enabled interactive elements (`button`, `a[href]`, `select`, `label[for]`, `[role="button"]`, `[role="tab"]`, `[role="switch"]`) and `cursor: not-allowed` on disabled controls.
  - Visible `2px solid` `:focus-visible` ring (`accentText` color, `2px` offset) on every focusable control; never strip focus outlines.
  - Modals and bottom sheets trap focus, close via `Escape`, and restore focus to their trigger element.
- **Mobile keyboard safety:** forms inside sheets use `KeyboardAvoidingView` + scroll-into-view padding so inputs are never hidden behind the soft keyboard.
- **Motion reduction:** when OS `prefers-reduced-motion: reduce` is active, disable slide/spring transitions and swap directly to instant opacity fades (`<= 120ms`).
