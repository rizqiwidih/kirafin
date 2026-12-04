import { describe, expect, it } from 'vitest';
import {
  formatFriendlyAuthError,
  hasAuthCallbackPayload,
  isConfiguredAuthCallbackUrl,
  parseAuthCallbackParams,
} from '../src/services/authCallbackParser';

describe('@kirafin/mobile Supabase auth callback parser and errors', () => {
  it('extracts PKCE code from query string on deep link callback URL', () => {
    const parsed = parseAuthCallbackParams('kirafin://auth/callback?code=pkce_12345');
    expect(hasAuthCallbackPayload(parsed)).toBe(true);
    expect(parsed.code).toBe('pkce_12345');
    expect(parsed.errorCode).toBeNull();
  });

  it('extracts implicit tokens or OTP token_hash from fragment/query', () => {
    const implicit = parseAuthCallbackParams(
      'kirafin://auth/callback#access_token=atk_1&refresh_token=rtk_2',
    );
    expect(hasAuthCallbackPayload(implicit)).toBe(true);
    expect(implicit.accessToken).toBe('atk_1');
    expect(implicit.refreshToken).toBe('rtk_2');

    const otp = parseAuthCallbackParams('kirafin://auth/callback?token_hash=th_abc&type=signup');
    expect(hasAuthCallbackPayload(otp)).toBe(true);
    expect(otp.tokenHash).toBe('th_abc');
    expect(otp.type).toBe('signup');
  });

  it('accepts only the configured app redirect and rejects foreign or lookalike URLs', () => {
    expect(isConfiguredAuthCallbackUrl('kirafin://auth/callback?code=pkce_12345')).toBe(true);
    expect(isConfiguredAuthCallbackUrl('kirafin:///auth/callback?token_hash=th&type=signup')).toBe(
      true,
    );
    expect(isConfiguredAuthCallbackUrl('kirafin://auth/callback/', 'kirafin')).toBe(true);

    expect(isConfiguredAuthCallbackUrl('https://evil.example/auth/callback?code=x')).toBe(false);
    expect(isConfiguredAuthCallbackUrl('kirafin://evil.example/callback?code=x')).toBe(false);
    expect(isConfiguredAuthCallbackUrl('kirafin://auth/other?code=x')).toBe(false);
    expect(isConfiguredAuthCallbackUrl('kirafin://auth/callback?code=x', 'other')).toBe(false);
    expect(isConfiguredAuthCallbackUrl('not a url')).toBe(false);
  });

  it('maps unsupported Google provider error to actionable Indonesian and English messages', () => {
    const idMsg = formatFriendlyAuthError('Unsupported provider: provider is not enabled', 'id');
    expect(idMsg).toContain('Supabase Dashboard');
    expect(idMsg).toContain('Google');

    const enMsg = formatFriendlyAuthError('Unsupported provider: provider is not enabled', 'en');
    expect(enMsg).toContain('Supabase Dashboard');
  });
});
