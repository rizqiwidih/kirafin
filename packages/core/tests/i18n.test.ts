import { describe, expect, it } from 'vitest';
import {
  DYNAMIC_COPY_DICTIONARY,
  type DynamicCopyKey,
  formatDateTimeLabel,
  formatDynamicCopy,
  formatTimeLabel,
  STATIC_UI_LABELS,
  TONE_DIRECTIVES,
  translateCategoryLabel,
  UI_COPY_DICTIONARY,
} from '../src';

const LOCALES = ['id', 'en'] as const;
const TONES = ['silly', 'professional', 'formal_brief', 'casual_friendly', 'toxic'] as const;

const FORBIDDEN_BUZZWORDS = [
  'ai powered',
  'ai-powered',
  'revolutionary',
  'next generation',
  'next-generation',
  'seamless',
  'unlock',
  'elevate',
];

const FORBIDDEN_HATE_TERMS = ['kafir', 'cina', 'pribumi', 'anjing', 'babi', 'retard'];

describe('@kirafin/core bilingual 5-persona copy dictionary', () => {
  it('enforces 100% key parity across 2 locales x 5 personas (10 variants)', () => {
    const enKeys = Object.keys(DYNAMIC_COPY_DICTIONARY.en).sort();
    const idKeys = Object.keys(DYNAMIC_COPY_DICTIONARY.id).sort();
    expect(idKeys).toEqual(enKeys);

    for (const key of enKeys as DynamicCopyKey[]) {
      for (const locale of LOCALES) {
        for (const tone of TONES) {
          const text = DYNAMIC_COPY_DICTIONARY[locale][key][tone];
          expect(text.trim().length).toBeGreaterThan(5);
        }
      }
    }

    expect(Object.keys(STATIC_UI_LABELS.id).sort()).toEqual(
      Object.keys(STATIC_UI_LABELS.en).sort(),
    );

    for (const section of Object.keys(UI_COPY_DICTIONARY.en) as Array<
      keyof typeof UI_COPY_DICTIONARY.en
    >) {
      expect(Object.keys(UI_COPY_DICTIONARY.id[section]).sort()).toEqual(
        Object.keys(UI_COPY_DICTIONARY.en[section]).sort(),
      );
    }
  });

  it('contains zero em dashes, zero AI buzzwords, and zero SARA/hate-speech terms', () => {
    const allStrings: string[] = [];

    for (const locale of LOCALES) {
      for (const key of Object.keys(DYNAMIC_COPY_DICTIONARY[locale]) as DynamicCopyKey[]) {
        for (const tone of TONES) {
          allStrings.push(DYNAMIC_COPY_DICTIONARY[locale][key][tone]);
        }
      }
      for (const label of Object.values(STATIC_UI_LABELS[locale])) {
        allStrings.push(label);
      }
      for (const section of Object.values(UI_COPY_DICTIONARY[locale])) {
        for (const value of Object.values(section as Record<string, string>)) {
          allStrings.push(value);
        }
      }
      for (const tone of TONES) {
        allStrings.push(TONE_DIRECTIVES[tone][locale]);
      }
    }

    for (const text of allStrings) {
      expect(text).not.toContain('—');
      const lower = text.toLowerCase();
      for (const buzz of FORBIDDEN_BUZZWORDS) {
        expect(lower).not.toContain(buzz);
      }
      for (const term of FORBIDDEN_HATE_TERMS) {
        expect(lower).not.toContain(term);
      }
    }
  });

  it('interpolates placeholder variables cleanly', () => {
    const msg = formatDynamicCopy('budget_warning_80', {
      locale: 'id',
      tone: 'professional',
      params: { category: 'Makanan', pct: 85 },
    });
    expect(msg).toContain('Makanan');
    expect(msg).toContain('85%');
  });

  it('translates seeded category labels and formats timestamps cleanly', () => {
    expect(translateCategoryLabel('Belanja Bulanan', 'en')).toBe('Groceries');
    expect(translateCategoryLabel('Food & Drink', 'id')).toBe('Makan & Minum');
    expect(translateCategoryLabel('Custom Hobby', 'en')).toBe('Custom Hobby');

    const iso = '2026-12-04T09:15:00.000Z';
    expect(formatTimeLabel(iso)).toMatch(/^\d{2}:\d{2}$/);
    expect(formatDateTimeLabel(iso, 'en')).toMatch(/^\d{2} Dec 2026 · \d{2}:\d{2}$/);
    expect(formatDateTimeLabel(iso, 'id', { includeYear: false })).toMatch(
      /^\d{2} Des · \d{2}:\d{2}$/,
    );
  });
});
