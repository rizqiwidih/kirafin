import { darkTheme } from './themes/dark';
import { lightTheme } from './themes/light';
import type { KirafinColorTokens } from './tokens/colors';

export type ResolvedTheme = 'dark' | 'light';

export function getThemeTokens(theme: ResolvedTheme): KirafinColorTokens {
  return theme === 'dark' ? darkTheme : lightTheme;
}

export * from './themes/dark';
export * from './themes/light';
export * from './tokens/colors';
export * from './tokens/motion';
export * from './tokens/radii';
export * from './tokens/spacing';
export * from './tokens/typography';
