import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  darkTheme,
  FONT_FAMILY,
  getThemeTokens,
  layout,
  lightTheme,
  motion,
  radii,
  SERIF_FONT_FAMILY,
  TOUCH_TARGET_GAP_MIN_PX,
  TOUCH_TARGET_MIN_PX,
} from '../src/index';

describe('@kirafin/ui Visual V2 tokens', () => {
  it('uses the violet dark palette with a light parity theme', () => {
    expect(darkTheme.bg).toBe('#000000');
    expect(darkTheme.accent).toBe('#8538FD');
    expect(darkTheme.gradientStart).toBe('#5E18EC');
    expect(lightTheme.bg).toBe('#F7F5FB');
    expect(lightTheme.accent).toBe('#7A2FE8');
    expect(getThemeTokens('dark')).toEqual(darkTheme);
    expect(getThemeTokens('light')).toEqual(lightTheme);
  });

  it('keeps every text pair at WCAG AA and control borders at 3:1', () => {
    for (const theme of [lightTheme, darkTheme]) {
      expect(contrastRatio(theme.textPrimary, theme.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textPrimary, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textSecondary, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textSecondary, theme.surfaceElevated)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textMuted, theme.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.textMuted, theme.surfaceElevated)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.accentText, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.onAccent, theme.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.income, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.expense, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.warning, theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.avatarText, theme.avatarBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.borderControl, theme.bg)).toBeGreaterThanOrEqual(3.0);
      expect(contrastRatio(theme.borderControl, theme.surfaceElevated)).toBeGreaterThanOrEqual(3.0);
    }
  });

  it('uses Sora and Instrument Serif with the 5-point grid', () => {
    expect(FONT_FAMILY).toBe('Sora');
    expect(SERIF_FONT_FAMILY).toBe('Instrument Serif');
    expect(layout.gridColumns).toBe(5);
    expect(layout.screenPadding).toBe(20);
    expect(radii.card).toBe(24);
    expect(radii.sheet).toBe(32);
    expect(radii.control).toBe(16);
    expect(radii.pill).toBe(999);
    expect(motion.fastMs).toBe(120);
    expect(motion.screenMs).toBe(280);
    expect(TOUCH_TARGET_MIN_PX).toBe(44);
    expect(TOUCH_TARGET_GAP_MIN_PX).toBe(8);
  });
});
