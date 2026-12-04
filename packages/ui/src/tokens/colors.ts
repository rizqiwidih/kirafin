function channelLuminance(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  return (
    0.2126 * channelLuminance(Number.parseInt(clean.slice(0, 2), 16)) +
    0.7152 * channelLuminance(Number.parseInt(clean.slice(2, 4), 16)) +
    0.0722 * channelLuminance(Number.parseInt(clean.slice(4, 6), 16))
  );
}

export function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export interface KirafinColorTokens {
  readonly bg: string;
  readonly surface: string;
  readonly surfaceElevated: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly textMuted: string;
  readonly accent: string;
  readonly accentText: string;
  readonly onAccent: string;
  readonly primary: string;
  readonly primaryPressed: string;
  readonly onPrimary: string;
  readonly gradientStart: string;
  readonly gradientMid: string;
  readonly gradientEnd: string;
  readonly glow: string;
  readonly income: string;
  readonly expense: string;
  readonly warning: string;
  readonly borderControl: string;
  readonly borderSubtle: string;
  readonly avatarBg: string;
  readonly avatarText: string;
  readonly sheetBg: string;
  readonly sheetSurface: string;
  readonly sheetHandle: string;
  readonly sheetTextPrimary: string;
  readonly sheetTextSecondary: string;
  readonly sheetAccentText: string;
  readonly sheetBorder: string;
  readonly autoCaptureDot: string;
}
