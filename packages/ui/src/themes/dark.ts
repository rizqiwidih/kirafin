import type { KirafinColorTokens } from '../tokens/colors';

// textMuted and warning are lighter than the raw reference values so every text
// pair keeps WCAG AA on the dark surfaces.
export const darkTheme: KirafinColorTokens = {
  bg: '#0D0D0D',
  surface: '#1C1C1C',
  surfaceElevated: '#262626',
  textPrimary: '#FFFFFF',
  textSecondary: '#A0A0A0',
  textMuted: '#9A9A9A',
  accent: '#D4FF00',
  accentText: '#D4FF00',
  onAccent: '#121212',
  income: '#3CC77A',
  expense: '#FF6B70',
  warning: '#FBBF24',
  borderControl: '#4A4A4A',
  borderSubtle: '#333333',
  avatarBg: '#7A9A1E',
  avatarText: '#121212',
  sheetBg: '#FFFFFF',
  sheetSurface: '#F2F2F2',
  sheetHandle: '#D4D4D8',
  sheetTextPrimary: '#121212',
  sheetTextSecondary: '#525852',
  sheetAccentText: '#3F6212',
  sheetBorder: '#ECECEC',
  autoCaptureDot: '#157A41',
};
