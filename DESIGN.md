# Kirafin Design Direction (`DESIGN.md`)

**Visual Identity:** Modern Fintech Minimalism (Clean Neobank UI, Bottom Sheet-Driven UI)
**Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 2`

## 1. Color System

- **Dark Canvas (Default):** `#0E110E` background, `#161A16` surface cards, `#1D221D` elevated cards, `#FFFFFF` primary text, `#8E928E` secondary muted text.
- **Light Canvas (WCAG AA Parity):** `#F6F7F5` background, `#FFFFFF` surface cards, `#F4F4F5` grouped surfaces, `#111111` primary text, `#525852` secondary muted text, `#3F6212` high-contrast olive link/active text.
- **Interactive Bottom Sheets & Modals (Mobile):** `#FFFFFF` crisp sheet surface, `#F4F4F5` grouped rows/cards, `#D4D4D8` drag handle, `rgba(14, 17, 14, 0.72)` backdrop.
- **Primary Accent:** `#C8F71F` (Acid Lime / Volt) paired with `#111111` dark foreground on primary CTAs (`Simpan`, `Izinkan notifikasi`, `Update Sekarang`, `Lanjut`, `+ Tambah`).
- **Profile Avatar Accent:** `#7A9A1E` (Olive Lime) with `#FFFFFF` initials.
- **Semantic Status:** Income `#22C55E` (Dark) / `#15803D` (Light), Expense `#FB7185` (Dark) / `#BE123C` (Light), Warning `#FBBF24` (Dark) / `#92400E` (Light), Auto-Capture Notification Dot `#16A34A`.

## 2. Typography & Numeric Hierarchy

- **Font Family:** `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) via `expo-font`.
- **Tabular Numbers:** `tabular-nums` mandatory on every balance, ledger row, budget limit, and currency input.
- **Nested Currency Typography:** Hero balances render `Rp` prefix and main integer groups at large bold weight (`700`), while the trailing 3 digits (`.xxx`) render smaller and dimmed for rapid scanning.

## 3. Geometry, Cards & Iconography

- **Bottom Sheets:** Top corners `28px` (`borderTopLeftRadius: 28`, `borderTopRightRadius: 28`), `36x4px` centered `#D4D4D8` drag handle, keyboard-aware `BottomSheetTextInput`.
- **Pill Controls:** `9999px` on primary CTA buttons, header `+ Tambah`, modal close `×`, and segmented tabs (`Umum` / `Tampilan`).
- **Wallet Cards:** Standard ISO bank card aspect ratio `1.586:1` with `20px` border radius, optional local-only cropped photo (`1260x794`), square logo (`256x256`), and luminance-checked contrast scrim.
- **Icons & Illustrations:** `lucide-react-native` (1.75px stroke matching Plus Jakarta Sans; excludes generic AI cliché glyphs) and custom `react-native-svg` vector diagrams for onboarding and NFC card placement.

## 4. Accessibility & Craft Guardrails

- Minimum `44x44px` interactive targets with >= `8px` spacing.
- Default balance mask (`••••••`) on every cold start (`isBalanceVisible = false`).
- Every data view ships Loading (skeleton), Empty (cause + action), and Error (cause + retry) states.
- Zero em dashes, zero AI marketing buzzwords, zero decorative emojis, zero fabricated numbers.
