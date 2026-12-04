import { z } from 'zod';

export const MobileEnvSchema = z.object({
  EXPO_PUBLIC_SUPABASE_URL: z.string().url('EXPO_PUBLIC_SUPABASE_URL must be a valid URL'),
  EXPO_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1, 'EXPO_PUBLIC_SUPABASE_ANON_KEY is required'),
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: z.string().optional(),
  EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID: z.string().optional(),
  EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: z.string().optional(),
  EXPO_PUBLIC_APP_SCHEME: z.string().min(1).default('kirafin'),
  EXPO_PUBLIC_WEB_BASE_URL: z.string().url().default('https://kirafin.vercel.app'),
  EXPO_PUBLIC_APP_ENV: z.enum(['development', 'preview', 'production']).default('development'),
  EXPO_PUBLIC_GITHUB_OWNER: z.string().min(1).default('rizqiwidih'),
  EXPO_PUBLIC_GITHUB_REPO: z.string().min(1).default('kirafin'),
});

export type MobileEnv = z.infer<typeof MobileEnvSchema>;

export function parseMobileEnv(input: Record<string, string | undefined>): MobileEnv {
  const result = MobileEnvSchema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid mobile environment configuration: ${details}`);
  }
  return result.data;
}

export function getMobileEnv(): MobileEnv {
  return parseMobileEnv({
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    EXPO_PUBLIC_APP_SCHEME: process.env.EXPO_PUBLIC_APP_SCHEME,
    EXPO_PUBLIC_WEB_BASE_URL: process.env.EXPO_PUBLIC_WEB_BASE_URL,
    EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
    EXPO_PUBLIC_GITHUB_OWNER: process.env.EXPO_PUBLIC_GITHUB_OWNER,
    EXPO_PUBLIC_GITHUB_REPO: process.env.EXPO_PUBLIC_GITHUB_REPO,
  });
}

// Offline-only builds may omit Supabase. A partial cloud config must fail fast.
export function assertMobileEnvIfConfigured(): void {
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL && !process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY) {
    return;
  }
  getMobileEnv();
}
