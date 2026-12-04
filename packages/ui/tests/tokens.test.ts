import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  darkTheme,
  FONT_FAMILY,
  getThemeTokens,
  lightTheme,
  radii,
  TOUCH_TARGET_GAP_MIN_PX,
  TOUCH_TARGET_MIN_PX,
} from '../src/index';

describe('@kirafin/ui SAVVR tokens', () => {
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

  it('keeps accent text readable in both themes', () => {
    for (const theme of [lightTheme, darkTheme]) {
      expect(contrastRatio(theme.onAccent, theme.accent)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps every text pair at WCAG AA', () => {
    for (const theme of [lightTheme, darkTheme]) {
      expect(contrastRatio(theme.textPrimary, theme.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textPrimary, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textSecondary, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textSecondary, theme.surfaceElevated)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textMuted, theme.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textMuted, theme.surfaceElevated)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.accentText, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.income, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.expense, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.warning, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.avatarText, theme.avatarBg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('uses Space Grotesk and the SAVVR radii', () => {
    expect(FONT_FAMILY).toBe('Space Grotesk');
    expect(radii.sheet).toBe(30);
    expect(radii.card).toBe(20);
    expect(radii.pill).toBe(999);
    expect(radii.control).toBe(14);
    expect(radii.chip).toBe(9);
    expect(radii.full).toBe(999);
    expect(TOUCH_TARGET_MIN_PX).toBe(44);
    expect(TOUCH_TARGET_GAP_MIN_PX).toBe(8);
  });
});
