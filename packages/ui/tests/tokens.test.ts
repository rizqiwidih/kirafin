import { describe, expect, it } from 'vitest';
import {
  darkTheme,
  getThemeTokens,
  lightTheme,
  radii,
  TOUCH_TARGET_GAP_MIN_PX,
  TOUCH_TARGET_MIN_PX,
} from '../src/index';

function linearize(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('@kirafin/ui WCAG AA contrast and ergonomics', () => {
  it('enforces >= 4.5:1 text contrast and >= 3:1 control border contrast in dark theme', () => {
    expect(contrastRatio(darkTheme.textPrimary, darkTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.textPrimary, darkTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.textPrimary, darkTheme.surfaceElevated)).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contrastRatio(darkTheme.textSecondary, darkTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.textSecondary, darkTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(darkTheme.textSecondary, darkTheme.surfaceElevated),
    ).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.textMuted, darkTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.textMuted, darkTheme.surfaceElevated)).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contrastRatio(darkTheme.onAccent, darkTheme.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.accentText, darkTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.income, darkTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.expense, darkTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.warning, darkTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.borderControl, darkTheme.bg)).toBeGreaterThanOrEqual(3.0);
    expect(contrastRatio(darkTheme.borderControl, darkTheme.surface)).toBeGreaterThanOrEqual(3.0);
    expect(contrastRatio(darkTheme.avatarText, darkTheme.avatarBg)).toBeGreaterThanOrEqual(4.5);
  });

  it('enforces >= 4.5:1 text contrast and >= 3:1 control border contrast in light theme and white sheet', () => {
    expect(contrastRatio(lightTheme.textPrimary, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.textPrimary, lightTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.textSecondary, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.textSecondary, lightTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.textMuted, lightTheme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.onAccent, lightTheme.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.accentText, lightTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.income, lightTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.expense, lightTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.warning, lightTheme.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTheme.borderControl, lightTheme.bg)).toBeGreaterThanOrEqual(3.0);
    expect(contrastRatio(lightTheme.borderControl, lightTheme.surface)).toBeGreaterThanOrEqual(3.0);

    expect(contrastRatio(darkTheme.sheetTextPrimary, darkTheme.sheetBg)).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(
      contrastRatio(darkTheme.sheetTextSecondary, darkTheme.sheetSurface),
    ).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkTheme.sheetAccentText, darkTheme.sheetBg)).toBeGreaterThanOrEqual(4.5);
  });

  it('resolves themes, neobank radii, and locks minimum 44px touch targets', () => {
    expect(getThemeTokens('dark')).toEqual(darkTheme);
    expect(getThemeTokens('light')).toEqual(lightTheme);
    expect(radii.card).toBe(20);
    expect(radii.sheet).toBe(28);
    expect(radii.full).toBe(9999);
    expect(TOUCH_TARGET_MIN_PX).toBe(44);
    expect(TOUCH_TARGET_GAP_MIN_PX).toBe(8);
  });
});
