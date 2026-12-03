import { getCurrencyExponent } from '../types/domain';
import { formatMoney } from './money';

export interface NestedCurrencyParts {
  readonly sign: '' | '+' | '-';
  readonly prefix: string;
  readonly major: string;
  readonly tail: string;
}

const KNOWN_PREFIXES = ['S$', 'A$', 'RM', 'Rp', '$', '€', '¥', '£'] as const;

export function splitNestedCurrencyParts(
  amountMinor: number,
  currencyCode: string,
  options: { readonly showPlusSign?: boolean } = {},
): NestedCurrencyParts {
  const formatted = formatMoney(amountMinor, currencyCode, options);
  const sign: '' | '+' | '-' = formatted.startsWith('-')
    ? '-'
    : formatted.startsWith('+')
      ? '+'
      : '';
  const withoutSign = sign ? formatted.slice(1) : formatted;

  let prefix = '';
  let numericPart = withoutSign;

  for (const candidate of KNOWN_PREFIXES) {
    if (withoutSign.startsWith(candidate)) {
      prefix = candidate;
      numericPart = withoutSign.slice(candidate.length);
      break;
    }
  }

  if (!prefix) {
    const spaceIdx = withoutSign.indexOf(' ');
    if (spaceIdx > 0) {
      prefix = withoutSign.slice(0, spaceIdx + 1);
      numericPart = withoutSign.slice(spaceIdx + 1);
    }
  }

  const exponent = getCurrencyExponent(currencyCode);
  if (exponent > 0) {
    const dotIdx = numericPart.lastIndexOf('.');
    if (dotIdx > 0) {
      return {
        sign,
        prefix,
        major: numericPart.slice(0, dotIdx),
        tail: numericPart.slice(dotIdx),
      };
    }
    return { sign, prefix, major: numericPart, tail: '' };
  }

  const sep = currencyCode.trim().toUpperCase() === 'IDR' ? '.' : ',';
  const lastSepIdx = numericPart.lastIndexOf(sep);
  if (lastSepIdx > 0 && numericPart.length - lastSepIdx === 4) {
    return {
      sign,
      prefix,
      major: numericPart.slice(0, lastSepIdx),
      tail: numericPart.slice(lastSepIdx),
    };
  }

  return {
    sign,
    prefix,
    major: numericPart,
    tail: '',
  };
}
