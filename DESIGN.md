# Kirafin Design Direction (`DESIGN.md`)

**Visual Identity:** Modern Fintech Minimalism (Clean Neobank UI, Bottom Sheet-Driven UI)
**Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 2`

## 1. Color System

Light is the default presentation; dark keeps full parity.

- **Canvas:** light `#F5F5F5`, dark `#0D0D0D`. **Ink:** `#121212` / `#FFFFFF`.
- **Surfaces:** `#FFFFFF` / `#1C1C1C`; soft `#F2F2F2` / `#262626`; line `#ECECEC` / `#333333`.
- **Accent:** `#D4FF00` with `#121212` foreground, taken from the captured reference artifact.
- **Semantic:** income `#157A41` / `#3CC77A`, expense `#C42F36` / `#FF6B70`, warning `#B45309` / `#FBBF24`.
- **Sheets:** white in both themes, handle `#D4D4D8`, border `#ECECEC`.
- **Two AA corrections from the captured values:** light warning is darker than `#E59A00`, and dark muted text is `#9A9A9A` instead of `#6B6B6B`, so every text pair keeps 4.5:1 on its surface.

## 2. Typography & Numeric Hierarchy

- **Font Family:** `Space Grotesk` (`400`, `500`, `600`, `700`). Chosen because it is the reference artifact's typeface, not as a default sans.
- **Tabular Numbers:** `tabular-nums` mandatory on every balance, ledger row, budget limit, and currency input.
- **Nested Currency Typography:** Hero balances render `Rp` prefix and main integer groups at large bold weight, while the trailing digits render smaller and dimmed for rapid scanning.

## 3. Geometry, Cards & Iconography

- **Radii:** pill `999`, sheet `30`, card `20`, control `14`, chip `9`.
- **Bottom Sheets:** `30px` top corners, `40x4` handle in `sheetHandle`, keyboard-aware and restored on blur.
- **Wallet Cards:** ISO card aspect ratio `1.586:1`, `20px` radius, local-only media.
- **Icons:** `lucide-react-native`, kept from the existing repository and chosen for relevance to the label, never as decoration.

## 4. Accessibility & Craft Guardrails

- Minimum `44x44px` interactive targets with >= `8px` spacing.
- Default balance mask (`••••••`) on every cold start (`isBalanceVisible = false`).
- Every data view ships Loading (skeleton), Empty (cause + action), and Error (cause + retry) states.
- Zero em dashes, zero AI marketing buzzwords, zero decorative emojis, zero fabricated numbers.
