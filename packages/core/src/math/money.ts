import { DEFAULT_BALANCE_MASK, getCurrencyExponent } from '../types/domain';
import { allocateExactShares, assertSafeMinorAmount, divideHalfUp } from './rounding';

export function parseMoneyInputOrZero(text: string): number {
  const digits = text.replace(/[^0-9]/g, '');
  return digits ? Number.parseInt(digits, 10) : 0;
}

export interface FormatMoneyOptions {
  readonly masked?: boolean;
  readonly showPlusSign?: boolean;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  IDR: 'Rp',
  USD: '$',
  SGD: 'S$',
  EUR: '€',
  JPY: '¥',
  MYR: 'RM',
  GBP: '£',
  AUD: 'A$',
};

function formatIntegerWithSeparator(absIntegerStr: string, separator: '.' | ','): string {
  return absIntegerStr.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

export function formatMoney(
  amountMinor: number,
  currencyCode: string,
  options: FormatMoneyOptions = {},
): string {
  if (options.masked) {
    return DEFAULT_BALANCE_MASK;
  }

  assertSafeMinorAmount(amountMinor, 'amountMinor');
  const code = currencyCode.trim().toUpperCase();
  const exponent = getCurrencyExponent(code);
  const symbol = CURRENCY_SYMBOLS[code] ?? `${code} `;
  const isNegative = amountMinor < 0;
  const prefix = isNegative ? '-' : options.showPlusSign && amountMinor > 0 ? '+' : '';
  const absMinor = Math.abs(amountMinor);

  if (exponent === 0) {
    const thousandsSep = code === 'IDR' ? '.' : ',';
    const formattedInt = formatIntegerWithSeparator(String(absMinor), thousandsSep);
    return `${prefix}${symbol}${formattedInt}`;
  }

  const divisor = 10 ** exponent;
  const wholePart = Math.floor(absMinor / divisor);
  const fracPart = String(absMinor % divisor).padStart(exponent, '0');
  const formattedWhole = formatIntegerWithSeparator(String(wholePart), ',');
  return `${prefix}${symbol}${formattedWhole}.${fracPart}`;
}

export function parseMoneyInput(raw: string, currencyCode: string): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Amount input cannot be empty');
  }

  const isNegative = trimmed.startsWith('-');
  const cleaned = trimmed
    .replace(/^[+-]/, '')
    .replace(/^(Rp|S\$|RM|A\$|USD|IDR|SGD|EUR|JPY|GBP|MYR|\$|€|¥|£)\s*/i, '')
    .replace(/\s+/g, '');

  if (!cleaned || !/^[0-9.,]+$/.test(cleaned)) {
    throw new Error(`Invalid monetary input: "${raw}"`);
  }

  const exponent = getCurrencyExponent(currencyCode);
  const sign = isNegative ? -1 : 1;

  if (exponent === 0) {
    // Strip dot/comma thousands separators; reject trailing fractional decimals on zero-exponent currencies.
    const normalizedDigits = cleaned.replace(/[.,]/g, '');
    if (!/^\d+$/.test(normalizedDigits)) {
      throw new Error(`Invalid zero-decimal amount: "${raw}"`);
    }
    const parsed = Number.parseInt(normalizedDigits, 10);
    return sign * assertSafeMinorAmount(parsed, 'parsedAmountMinor');
  }

  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');
  const sepIndex = Math.max(lastDot, lastComma);

  let wholeStr = cleaned.replace(/[.,]/g, '');
  let fracStr = '';

  if (sepIndex !== -1) {
    const afterSep = cleaned.slice(sepIndex + 1);
    const beforeSep = cleaned.slice(0, sepIndex).replace(/[.,]/g, '');
    if (afterSep.length > 0 && afterSep.length <= exponent) {
      wholeStr = beforeSep || '0';
      fracStr = afterSep;
    } else if (afterSep.length === 3 && exponent === 2) {
      // Three trailing digits indicate a thousands group rather than cents.
      wholeStr = cleaned.replace(/[.,]/g, '');
      fracStr = '';
    } else {
      throw new Error(`Too many decimal places for ${currencyCode}: "${raw}"`);
    }
  }

  const paddedFrac = fracStr.padEnd(exponent, '0');
  const combined =
    Number.parseInt(wholeStr, 10) * 10 ** exponent + Number.parseInt(paddedFrac || '0', 10);
  return sign * assertSafeMinorAmount(combined, 'parsedAmountMinor');
}

// Converts amountMinor using an integer rate scaled by 10^8 (matching NUMERIC(18, 8) in PostgreSQL).
export const FX_RATE_SCALE = 100_000_000;

export function parseFxRateToScaled(rateDecimalString: string | number): number {
  const numeric =
    typeof rateDecimalString === 'number' ? rateDecimalString : Number(rateDecimalString);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    throw new RangeError(`FX rate must be a positive finite number, received ${rateDecimalString}`);
  }
  const scaled = Math.round(numeric * FX_RATE_SCALE);
  return assertSafeMinorAmount(scaled, 'fxRateScaled');
}

export function convertFxMinor(params: {
  amountMinor: number;
  fromCurrency: string;
  toCurrency: string;
  apiRate?: number;
  manualRateOverride?: number;
}): number {
  assertSafeMinorAmount(params.amountMinor, 'amountMinor');
  const fromCode = params.fromCurrency.trim().toUpperCase();
  const toCode = params.toCurrency.trim().toUpperCase();
  if (fromCode === toCode) {
    return params.amountMinor;
  }

  const effectiveRate = params.manualRateOverride ?? params.apiRate;
  if (effectiveRate === undefined) {
    throw new Error(
      'Either apiRate or manualRateOverride is required for cross-currency conversion',
    );
  }

  const fromExp = getCurrencyExponent(fromCode);
  const toExp = getCurrencyExponent(toCode);
  const scaledRate = parseFxRateToScaled(effectiveRate);

  // Convert minor_from -> minor_to using exact integer arithmetic when within safe range,
  // falling back to BigInt so large IDR sums never overflow 2^53 - 1.
  const numerator = BigInt(params.amountMinor) * BigInt(scaledRate) * 10n ** BigInt(toExp);
  const denominator = BigInt(FX_RATE_SCALE) * 10n ** BigInt(fromExp);

  const sign = numerator < 0n ? -1n : 1n;
  const absNum = numerator < 0n ? -numerator : numerator;
  const quotient = absNum / denominator;
  const remainder = absNum % denominator;
  const rounded = remainder * 2n >= denominator ? quotient + 1n : quotient;
  const signedResult = rounded === 0n ? 0n : sign * rounded;

  return assertSafeMinorAmount(Number(signedResult), 'convertedMinor');
}

export interface InstallmentItem {
  readonly index: number;
  readonly totalInstallments: number;
  readonly dueDate: string;
  readonly amountMinor: number;
}

function daysInMonthUtc(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function addMonthsClamped(localDate: string, monthsToAdd: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!match) {
    throw new Error(`Invalid YYYY-MM-DD date: "${localDate}"`);
  }
  const year = Number.parseInt(match[1] ?? '0', 10);
  const month = Number.parseInt(match[2] ?? '0', 10);
  const day = Number.parseInt(match[3] ?? '0', 10);

  const zeroBasedMonth = year * 12 + (month - 1) + monthsToAdd;
  const targetYear = Math.floor(zeroBasedMonth / 12);
  const targetMonth = (zeroBasedMonth % 12) + 1;
  const maxDay = daysInMonthUtc(targetYear, targetMonth);
  const clampedDay = Math.min(day, maxDay);

  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function calculateInstallmentSchedule(
  totalMinor: number,
  months: number,
  firstDueDate: string,
): InstallmentItem[] {
  assertSafeMinorAmount(totalMinor, 'totalMinor');
  if (totalMinor <= 0) {
    throw new RangeError('totalMinor must be positive');
  }
  if (!Number.isSafeInteger(months) || months <= 0) {
    throw new RangeError('months must be a positive safe integer');
  }

  const shares = allocateExactShares(totalMinor, months);
  return shares.map((amountMinor, idx) => ({
    index: idx + 1,
    totalInstallments: months,
    dueDate: addMonthsClamped(firstDueDate, idx),
    amountMinor,
  }));
}

export { divideHalfUp };
