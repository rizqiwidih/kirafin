# Kirafin Visual V2: Layout, Motion, and Flow Delta

- Date: 2026-12-04
- Status: approved by owner
- Source: 7 screenshots of a Behance fintech wallet case study
- Scope: visual language, motion, and interaction layout. Domain, RLS, sync, and native modules are unchanged.

## 1. What is adopted

| From the reference | Decision |
| --- | --- |
| Near-black canvas, deep surface, violet primary | Adopted |
| Violet gradient on balance card, active FAB, chart fill | Adopted, limited to those three uses |
| 5-column grid, 20px margins, 353px content at 393px | Adopted |
| Large thin numerals, grotesk headings, serif italic accent | Adopted |
| Pill actions, transaction rows, segmented ranges, filter sheet | Adopted |
| Glow on every element, gradient text, 3D phone mockups, marketing copy | Rejected |

Brand safety: no Behance copy, logos, or device renders. All copy is Kirafin copy.

## 2. Design tokens

### Dark (default)

| Token | Value |
| --- | --- |
| bg | `#000000` |
| surface / surfaceElevated | `#0E0E0E` / `#161616` |
| borderSubtle / borderControl | `#1E1E1E` / `#5A5A5A` |
| textPrimary / textSecondary / textMuted | `#FFFFFF` / `#A8A8A8` / `#8A8A8A` |
| accent / primaryPressed | `#8538FD` / `#6E2BE0` |
| onAccent | `#FFFFFF` |
| accentText | `#C9A7FF` |
| income / expense / warning | `#3DDC84` / `#FF5C6C` / `#F5B84A` |
| gradientStart / Mid / End | `#5E18EC` / `#A083F5` / `#E3EDFF` |
| glow | `rgba(133, 56, 253, 0.35)` |

### Light (parity)

| Token | Value |
| --- | --- |
| bg / surface / surfaceElevated | `#F7F5FB` / `#FFFFFF` / `#F1EDF9` |
| borderSubtle / borderControl | `#E6E0F0` / `#8E83A3` |
| textPrimary / textSecondary / textMuted | `#121212` / `#55505F` / `#6B6578` |
| accent / primaryPressed | `#7A2FE8` / `#5B21B6` |
| onAccent | `#FFFFFF` |
| accentText | `#4A1D96` |
| income / expense / warning | `#157A41` / `#C42F36` / `#8A5A00` |

Rule: violet text is allowed only at large size or as `accentText`. Body text is white in dark, near-black in light. Every text pair is verified at 4.5:1; control borders at 3:1.

## 3. Typography

- UI: `Sora` 400/500/600/700. Headings tight tracking, sentence case.
- Accent: `Instrument Serif` italic, only for one short line per screen.
- Numerals: Sora 300/400, `tabular-nums`, balance 56/60, amount rows 15/20.
- Scale: display 56/60, h1 32/36, h2 24/28, card 16/22 600, body 14/20, caption 12/16 500.
- No all-caps labels. No gradient text.

## 4. Grid, spacing, radii

- 5-column grid, 20px screen padding, 8px gutter. Content max 560 on phone, 1200 on web.
- Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40.
- Radii: card 24, sheet 32, control 16, chip/pill 999.
- Elevation: border plus gradient. No drop shadows except none.
- Glow only on the center FAB and the balance card edge.

## 5. Motion

| Event | Duration | Easing |
| --- | --- | --- |
| Press | 120ms, scale 0.97 | ease-out |
| Segment switch | 200ms | cubic-bezier(0.2, 0.8, 0.2, 1) |
| Screen enter | 280ms, translateY 16 + fade | cubic-bezier(0, 0, 0.2, 1) |
| Card stagger | 320ms, 40ms offset | ease-out |
| Balance count-up | 600ms | ease-out |
| Chart draw | 700ms | ease-out |
| Sheet | spring damping 0.85, backdrop 180ms | spring |
| Reduced motion | opacity only | none |

Motion never loops. Every animation has a trigger. Reduced motion removes transforms and count-up.

## 6. Components (mobile)

`BalanceCard`, `ActionPill`, `TransactionRow`, `ScreenHeader`, `SectionHeader`, `StatCard`, `SegmentedControl`, `FilterSheet`, `AreaChart`, `BarChart`, `ArcGauge`, `ScoreRing`, `AvatarStack`, `Chip`, `BottomNav`, `AppSheet`.

Each keeps the current behavior and states: loading, empty, error, disabled, pressed, focus.

## 7. Flow delta

| Screen | Current | V2 |
| --- | --- | --- |
| Dashboard | hero balance, inline quick actions, drafts, FX ticker | greeting header, gradient balance, 4 pill actions (Catat, Transfer, Split, Scan), People row (shared workspaces), recent list, drafts card |
| Bottom nav | 4 tabs plus direct-add FAB | 4 destinations plus center FAB opening an action sheet |
| Transactions | inline filter chips, modal detail | filter button opening FilterSheet (category, type, wallet, date), grouped list with TransactionRow, same detail sheet |
| Wallets | card list, detail sheet | card stack, group sections, action row, statement entry for credit cards |
| Budget | 50/30/20 bars, categories | segmented range, three gradient bars, category rows with progress |
| Reports | cycle cards, charts | segmented ranges, area chart, bar chart, gauges, score ring, streak link |
| AI | chat and provider settings | AI score card, insight cards, chat unchanged |
| Settings | grouped rows | grouped rows with violet active states, same actions |
| Onboarding | multi-step | same steps, new visuals and motion |
| Quick add | keypad, voice, scan | same flows from the action sheet, new chrome |
| Profile, legal, couple, statement | basic screens | new primitives, same data and actions |

No action is removed. Every previous destination stays reachable in at most two taps.

## 8. What must not change

Transaction math, split validation, outbox, LWW sync, RLS, invite redemption, owner-only actions, account deletion order, NFC, notification listener, widget, PIN and biometric flow.

## 9. Rollout

1. Tokens, fonts, motion, contrast tests.
2. Primitives and the three spike screens: dashboard, transactions, wallets.
3. Remaining mobile screens.
4. Web companion with the same tokens and components.
5. QA gates: 320px and 393px, light and dark, reduced motion, keyboard, all states, screenshots.

## 10. Acceptance

- Contrast: every text pair 4.5:1, control borders 3:1, verified by test.
- No horizontal overflow at 320px.
- Touch targets 44px with 8px gaps.
- No looping motion; reduced motion honored.
- Every old action reachable; no new backend calls.
- No em dash, no AI buzzwords, no fabricated numbers.
