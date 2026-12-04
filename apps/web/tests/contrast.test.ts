import { contrastRatio, getThemeTokens } from '@kirafin/ui';
import { describe, expect, it } from 'vitest';

describe('SAVVR palette contrast', () => {
  it('keeps every text pair at WCAG AA in both themes', () => {
    for (const theme of ['light', 'dark'] as const) {
      const tokens = getThemeTokens(theme);
      const pairs: ReadonlyArray<readonly [string, string, number]> = [
        [tokens.textPrimary, tokens.bg, 4.5],
        [tokens.textSecondary, tokens.surface, 4.5],
        [tokens.onAccent, tokens.accent, 4.5],
        [tokens.income, tokens.surface, 4.5],
        [tokens.expense, tokens.surface, 4.5],
        [tokens.warning, tokens.surface, 4.5],
      ];
      for (const [foreground, background, minimum] of pairs) {
        expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(minimum);
      }
    }
  });
});
