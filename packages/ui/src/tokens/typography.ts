export const FONT_FAMILY = 'Sora';
export const SERIF_FONT_FAMILY = 'Instrument Serif';

export const fontFamilies = {
  sans: '"Sora", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  serif: '"Instrument Serif", Georgia, "Times New Roman", serif',
} as const;

export interface TypographyStep {
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly fontWeight: '300' | '400' | '500' | '600' | '700';
  readonly letterSpacing?: string;
  readonly tabularNums: boolean;
}

export const typographyMobile: Record<
  'displayBalance' | 'heading1' | 'heading2' | 'cardTitle' | 'body' | 'amountRow' | 'caption',
  TypographyStep
> = {
  displayBalance: {
    fontSize: 56,
    lineHeight: 60,
    fontWeight: '300',
    letterSpacing: '-0.03em',
    tabularNums: true,
  },
  heading1: { fontSize: 32, lineHeight: 36, fontWeight: '600', tabularNums: false },
  heading2: { fontSize: 24, lineHeight: 28, fontWeight: '600', tabularNums: false },
  cardTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600', tabularNums: false },
  body: { fontSize: 14, lineHeight: 20, fontWeight: '400', tabularNums: false },
  amountRow: { fontSize: 15, lineHeight: 20, fontWeight: '600', tabularNums: true },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500', tabularNums: true },
};

export const typographyDesktop: Record<
  'displayBalance' | 'heading1' | 'heading2' | 'cardTitle' | 'body' | 'amountRow' | 'caption',
  TypographyStep
> = {
  displayBalance: {
    fontSize: 64,
    lineHeight: 68,
    fontWeight: '300',
    letterSpacing: '-0.03em',
    tabularNums: true,
  },
  heading1: { fontSize: 40, lineHeight: 44, fontWeight: '600', tabularNums: false },
  heading2: { fontSize: 28, lineHeight: 32, fontWeight: '600', tabularNums: false },
  cardTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600', tabularNums: false },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400', tabularNums: false },
  amountRow: { fontSize: 16, lineHeight: 22, fontWeight: '600', tabularNums: true },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500', tabularNums: true },
};

export const serifAccent = {
  fontFamily: SERIF_FONT_FAMILY,
  fontSize: 28,
  lineHeight: 32,
  fontStyle: 'italic' as const,
  fontWeight: '400' as const,
};
