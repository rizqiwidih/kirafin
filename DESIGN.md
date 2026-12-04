# Kirafin Design Direction (`DESIGN.md`)

**Visual Identity:** Dark fintech wallet with a violet signal color, large quiet numerals, and sheet-driven actions.
**Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 2`
**Source of truth:** `docs/superpowers/specs/2026-12-04-visual-v2-design.md`

## 1. Color System

Dark is the default presentation; light keeps full parity.

| Token | Dark | Light |
| --- | --- | --- |
| `bg` | `#000000` | `#F7F5FB` |
| `surface` / `surfaceElevated` | `#0E0E0E` / `#161616` | `#FFFFFF` / `#F1EDF9` |
| `borderSubtle` / `borderControl` | `#1E1E1E` / `#666666` | `#E6E0F0` / `#8E83A3` |
| `textPrimary` / `textSecondary` / `textMuted` | `#FFFFFF` / `#A8A8A8` / `#8A8A8A` | `#121212` / `#55505F` / `#6B6578` |
| `accent` / `primaryPressed` | `#8538FD` / `#6E2BE0` | `#7A2FE8` / `#5B21B6` |
| `onAccent` / `accentText` | `#FFFFFF` / `#C9A7FF` | `#FFFFFF` / `#4A1D96` |
| `income` / `expense` / `warning` | `#3DDC84` / `#FF5C6C` / `#F5B84A` | `#157A41` / `#C42F36` / `#8A5A00` |
| `gradientStart` / `Mid` / `End` | `#5E18EC` / `#A083F5` / `#E3EDFF` | same |
| `glow` | `rgba(133, 56, 253, 0.35)` | `rgba(122, 47, 232, 0.18)` |

Rules:

- Violet gradient is limited to the balance card, the center FAB, and chart fill.
- Glow only on the center FAB and the balance card edge.
- Every text pair is verified at 4.5:1; control borders at 3:1.
- No gradient text. No decorative color outside semantics.

## 2. Typography & Numeric Hierarchy

- **UI:** `Sora` 400/500/600/700. Headings use sentence case and tight tracking.
- **Accent:** `Instrument Serif` italic, at most one short line per screen.
- **Numerals:** Sora 300/400 with `tabular-nums` on every balance, ledger row, budget limit, and currency input.
- **Scale:** display 56/60, h1 32/36, h2 24/28, card title 16/22 600, body 14/20, amount row 15/20 600, caption 12/16 500.
- **Nested currency:** `Rp` and main integer groups render large; trailing digits render smaller and dimmed.

## 3. Grid, Spacing & Geometry

- 5-column grid, 20px screen padding, 8px gutter. Content max 560 on phone, 1200 on web.
- Spacing: 4, 8, 12, 16, 20, 24, 32, 40.
- Radii: card `24`, sheet `32`, control `16`, chip/pill `999`.
- Elevation: border plus gradient. No drop shadows except the FAB glow.
- Bottom sheets: 32px top corners, 40x4 handle, keyboard aware, restored on blur.
- Wallet cards: ISO `1.586:1` aspect ratio, 24px radius, local-only media.

## 4. Components

`BalanceCard`, `ActionPill`, `TransactionRow`, `ScreenHeader`, `SectionHeader`, `StatCard`, `SegmentedControl`, `FilterSheet`, `AreaChart`, `BarChart`, `ArcGauge`, `ScoreRing`, `AvatarStack`, `Chip`, `BottomNav`, `AppSheet`.

Each component keeps loading, empty, error, disabled, pressed, and focus states. Icons are `lucide-react-native`, chosen for the label, never as decoration.

## 5. Motion

| Event | Duration | Easing |
| --- | --- | --- |
| Press | 120ms, scale 0.97 | ease-out |
| Segment switch | 200ms | standard |
| Screen enter | 280ms, translateY 16 + fade | enter |
| Card stagger | 320ms, 40ms offset | ease-out |
| Balance count-up | 600ms | ease-out |
| Chart draw | 700ms | ease-out |
| Sheet | spring, damping 0.85, backdrop 180ms | spring |
| Reduced motion | opacity only | none |

Motion never loops. Every animation has a trigger. Reduced motion removes transforms and count-up.

## 6. Flow Deltas

- Dashboard: greeting, gradient balance, four pill actions (Catat, Transfer, Split, Scan), People row, recent rows, drafts.
- Bottom nav: four destinations plus a center FAB that opens the quick-capture sheet.
- Transactions: filter button opens `FilterSheet`; grouped rows keep the existing detail sheet.
- Wallets: card stack, grouped sections, action row, statement entry for credit cards.
- Budget, reports, AI, settings, onboarding, quick add, profile, legal, couple, and statement: new primitives and layout, same data and actions.

No action is removed. Every previous destination stays reachable in at most two taps.

## 7. Accessibility & Craft Guardrails

- Minimum `44x44px` interactive targets with at least `8px` spacing.
- The dashboard eye hides only the hero balance. Budget, transaction, wallet, planning, report, and scan amounts stay visible; the eye never masks the whole app. On web, page-level eye controls mask only the page summary total, never list or card amounts. The hero still starts masked on cold start (`isBalanceVisible = false`).
- Every data view ships loading (skeleton), empty (cause + action), and error (cause + retry) states.
- Zero em dashes, zero marketing buzzwords, zero decorative emojis, zero fabricated numbers.
- Domain rules locked: transaction math, split validation, outbox, LWW sync, RLS, invite redemption, owner-only actions, deletion order, NFC, notification listener, widget, PIN, and biometric flow.
