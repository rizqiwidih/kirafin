import { getThemeTokens } from '@kirafin/ui';
import { describe, expect, it } from 'vitest';
import { tabBarStyle } from '../src/navigation/style';

describe('tab bar style', () => {
  it('uses the 64 px SAVVR capsule with token colors', () => {
    const tokens = getThemeTokens('light');
    const bar = tabBarStyle(tokens);
    expect(bar.height).toBe(64);
    expect(bar.backgroundColor).toBe(tokens.surface);
    expect(bar.borderColor).toBe(tokens.borderSubtle);
    expect(bar.activeTint).toBe(tokens.accent);
    expect(bar.activeLabel).toBe(tokens.onAccent);
  });
});
