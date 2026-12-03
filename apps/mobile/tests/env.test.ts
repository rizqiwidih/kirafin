import { describe, expect, it } from 'vitest';
import { parseMobileEnv } from '../src/lib/env';

describe('@kirafin/mobile env validator', () => {
  it('accepts valid public mobile environment variables', () => {
    const env = parseMobileEnv({
      EXPO_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-value',
    });

    expect(env.EXPO_PUBLIC_SUPABASE_URL).toBe('https://demo.supabase.co');
    expect(env.EXPO_PUBLIC_APP_SCHEME).toBe('kirafin');
    expect(env.EXPO_PUBLIC_APP_ENV).toBe('development');
    expect(env.EXPO_PUBLIC_GITHUB_OWNER).toBe('rizqiwidih');
    expect(env.EXPO_PUBLIC_GITHUB_REPO).toBe('kirafin');
  });

  it('fails fast with clear diagnostics when Supabase configuration is missing', () => {
    expect(() =>
      parseMobileEnv({
        EXPO_PUBLIC_SUPABASE_URL: 'not-a-url',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: '',
      }),
    ).toThrow(/Invalid mobile environment configuration/);
  });
});
