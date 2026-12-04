export const motion = {
  fastMs: 120,
  baseMs: 200,
  screenMs: 280,
  enterMs: 320,
  staggerMs: 40,
  counterMs: 600,
  chartMs: 700,
  sheetSpringMs: 220,
  reducedMotionMs: 120,
  easing: {
    standard: [0.2, 0.8, 0.2, 1],
    enter: [0, 0, 0.2, 1],
    exit: [0.4, 0, 1, 1],
  },
  dials: {
    energy: 2,
    rhythm: 2,
    motion: 2,
  },
} as const;
