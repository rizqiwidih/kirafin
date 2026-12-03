export type InitialRouteDecision = 'hold' | '/onboarding' | '/(auth)/pin-lock' | '/(tabs)' | null;

export function resolveInitialRoute(params: {
  readonly isHydrated: boolean;
  readonly pinChecked: boolean;
  readonly hasCompletedOnboarding: boolean;
  readonly isLocked: boolean;
  readonly currentSegment: string | undefined;
}): InitialRouteDecision {
  if (!params.isHydrated || !params.pinChecked) {
    return 'hold';
  }

  if (params.isLocked) {
    if (params.currentSegment === '(auth)' || params.currentSegment === 'auth') {
      return null;
    }
    return '/(auth)/pin-lock';
  }

  if (!params.hasCompletedOnboarding) {
    if (
      params.currentSegment === 'onboarding' ||
      params.currentSegment === '(auth)' ||
      params.currentSegment === 'auth'
    ) {
      return null;
    }
    return '/onboarding';
  }

  if (params.currentSegment === 'onboarding') {
    return '/(tabs)';
  }

  return null;
}
