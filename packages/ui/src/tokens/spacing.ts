export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 48,
} as const;

// Minimum hit-target and spacing values required by WCAG and mobile ergonomics.
export const TOUCH_TARGET_MIN_PX = 44;
export const TOUCH_TARGET_GAP_MIN_PX = 8;

export const breakpoints = {
  narrowMax: 639,
  mediumMin: 640,
  mediumMax: 1024,
  wideMin: 1025,
  containerMaxWidth: 1280,
  sidebarExpandedWidth: 240,
  sidebarCollapsedWidth: 72,
  mobileBottomNavHeight: 64,
} as const;
