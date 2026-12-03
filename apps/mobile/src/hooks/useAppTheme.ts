import { getThemeTokens, type KirafinColorTokens } from '@kirafin/ui';
import { useColorScheme } from 'react-native';
import { usePreferencesStore } from '../stores';

export function useAppTheme(): {
  tokens: KirafinColorTokens;
  resolvedMode: 'dark' | 'light';
} {
  const systemScheme = useColorScheme();
  const themeMode = usePreferencesStore((s) => s.themeMode);

  const resolvedMode: 'dark' | 'light' =
    themeMode === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : themeMode;

  return {
    tokens: getThemeTokens(resolvedMode),
    resolvedMode,
  };
}
