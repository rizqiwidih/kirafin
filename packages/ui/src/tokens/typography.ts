export const FONT_FAMILY = 'Space Grotesk';

export const fontFamilies = {
  sans: '"Space Grotesk", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
} as const;

export interface TypographyStep {
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly fontWeight: '400' | '500' | '600' | '700';
  readonly letterSpacing?: string;
  readonly tabularNums: boolean;
}

export const typographyMobile: Record<
  'displayBalance' | 'heading1' | 'heading2' | 'cardTitle' | 'body' | 'amountRow' | 'caption',
  TypographyStep
> = {
  displayBalance: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: '-0.02em',
    tabularNums: true,
  },
  heading1: { fontSize: 22, lineHeight: 28, fontWeight: '700', tabularNums: false },
  heading2: { fontSize: 18, lineHeight: 24, fontWeight: '600', tabularNums: false },
  cardTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600', tabularNums: false },
  body: { fontSize: 14, lineHeight: 21, fontWeight: '400', tabularNums: false },
  amountRow: { fontSize: 15, lineHeight: 20, fontWeight: '600', tabularNums: true },
  caption: { fontSize: 12, lineHeight: 17, fontWeight: '500', tabularNums: true },
};

export const typographyDesktop: Record<
  'displayBalance' | 'heading1' | 'heading2' | 'cardTitle' | 'body' | 'amountRow' | 'caption',
  TypographyStep
> = {
  displayBalance: {
    fontSize: 36,
    lineHeight: 44,
    fontWeight: '700',
    letterSpacing: '-0.02em',
    tabularNums: true,
  },
  heading1: { fontSize: 26, lineHeight: 34, fontWeight: '700', tabularNums: false },
  heading2: { fontSize: 20, lineHeight: 28, fontWeight: '600', tabularNums: false },
  cardTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600', tabularNums: false },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400', tabularNums: false },
  amountRow: { fontSize: 15, lineHeight: 20, fontWeight: '600', tabularNums: true },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500', tabularNums: true },
};
