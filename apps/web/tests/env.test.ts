import { describe, expect, it } from 'vitest';
import { parseWebEnv } from '../src/lib/env';

describe('@kirafin/web env validator', () => {
  it('accepts valid public web environment variables', () => {
    const env = parseWebEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-value',
    });

    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe('https://demo.supabase.co');
    expect(env.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3000');
    expect(env.NEXT_PUBLIC_APP_ENV).toBe('development');
  });

  it('fails fast with clear diagnostics when required Supabase vars are invalid', () => {
    expect(() =>
      parseWebEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'invalid-url',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
      }),
    ).toThrow(/Invalid web environment configuration/);
  });
});
