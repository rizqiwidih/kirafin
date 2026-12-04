import type { KirafinColorTokens } from '@kirafin/ui';

export interface TabBarStyleValues {
  readonly height: number;
  readonly backgroundColor: string;
  readonly borderColor: string;
  readonly activeTint: string;
  readonly activeLabel: string;
}

export function tabBarStyle(tokens: KirafinColorTokens): TabBarStyleValues {
  return {
    height: 64,
    backgroundColor: tokens.surface,
    borderColor: tokens.borderSubtle,
    activeTint: tokens.accent,
    activeLabel: tokens.onAccent,
  };
}
