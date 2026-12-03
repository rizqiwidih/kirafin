import { describe, expect, it } from 'vitest';
import { resolveInitialRoute } from '../src/services/onboardingGate';

describe('resolveInitialRoute cold-start route guard', () => {
  it('holds navigation until both preferences hydration and PIN check finish', () => {
    expect(
      resolveInitialRoute({
        isHydrated: false,
        pinChecked: true,
        hasCompletedOnboarding: false,
        isLocked: false,
        currentSegment: '(tabs)',
      }),
    ).toBe('hold');

    expect(
      resolveInitialRoute({
        isHydrated: true,
        pinChecked: false,
        hasCompletedOnboarding: true,
        isLocked: false,
        currentSegment: '(tabs)',
      }),
    ).toBe('hold');
  });

  it('routes first-install users directly to /onboarding without Home flicker', () => {
    expect(
      resolveInitialRoute({
        isHydrated: true,
        pinChecked: true,
        hasCompletedOnboarding: false,
        isLocked: false,
        currentSegment: '(tabs)',
      }),
    ).toBe('/onboarding');

    expect(
      resolveInitialRoute({
        isHydrated: true,
        pinChecked: true,
        hasCompletedOnboarding: false,
        isLocked: false,
        currentSegment: 'onboarding',
      }),
    ).toBeNull();
  });

  it('enforces PIN lock for locked users, exits /onboarding once completed, and preserves deep-link auth callback', () => {
    expect(
      resolveInitialRoute({
        isHydrated: true,
        pinChecked: true,
        hasCompletedOnboarding: true,
        isLocked: true,
        currentSegment: '(tabs)',
      }),
    ).toBe('/(auth)/pin-lock');

    expect(
      resolveInitialRoute({
        isHydrated: true,
        pinChecked: true,
        hasCompletedOnboarding: false,
        isLocked: true,
        currentSegment: 'onboarding',
      }),
    ).toBe('/(auth)/pin-lock');

    expect(
      resolveInitialRoute({
        isHydrated: true,
        pinChecked: true,
        hasCompletedOnboarding: false,
        isLocked: false,
        currentSegment: 'auth',
      }),
    ).toBeNull();

    expect(
      resolveInitialRoute({
        isHydrated: true,
        pinChecked: true,
        hasCompletedOnboarding: true,
        isLocked: false,
        currentSegment: 'onboarding',
      }),
    ).toBe('/(tabs)');
  });
});
