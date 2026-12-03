import type { TxType } from '../types/domain';

export interface ParsedVoiceDraft {
  readonly txType: TxType;
  readonly amountMinor: number;
  readonly currencyCode: string;
  readonly walletHint: string | null;
  readonly note: string;
  readonly rawTranscript: string;
}

const SLANG_FIXED_WORDS: Readonly<Record<string, number>> = {
  seceng: 1_000,
  goceng: 5_000,
  ceban: 10_000,
  noban: 20_000,
  goban: 50_000,
  cepek: 100_000,
};

const WALLET_HINT_WORDS = [
  'tunai',
  'cash',
  'bca',
  'mandiri',
  'bri',
  'bni',
  'bsi',
  'jago',
  'seabank',
  'blu',
  'gopay',
  'ovo',
  'dana',
  'shopeepay',
  'linkaja',
] as const;

const INCOME_KEYWORDS = [
  'gaji',
  'salary',
  'terima',
  'received',
  'dapat',
  'bonus',
  'masuk',
  'refund',
  'pendapatan',
  'income',
];

const TRANSFER_KEYWORDS = ['transfer ke', 'pindah saldo', 'top up', 'topup', 'isi saldo'];

function parseMultiplierAmount(rawNum: string, unit: string, isUsdContext: boolean): number | null {
  const normalizedNum =
    rawNum.includes(',') && rawNum.includes('.')
      ? rawNum.replace(/\./g, '').replace(',', '.')
      : rawNum.replace(',', '.');
  const numeric = Number.parseFloat(normalizedNum);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return null;
  }

  const lowerUnit = unit.toLowerCase();
  let multiplier = isUsdContext ? 100 : 1;
  if (lowerUnit === 'k' || lowerUnit === 'rb' || lowerUnit === 'ribu') {
    multiplier = isUsdContext ? 100_000 : 1_000;
  } else if (lowerUnit === 'jt' || lowerUnit === 'juta' || lowerUnit === 'm') {
    multiplier = isUsdContext ? 100_000_000 : 1_000_000;
  }

  const minor = Math.round(numeric * multiplier);
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

export function parseVoiceTranscript(transcript: string): ParsedVoiceDraft | null {
  const cleaned = transcript.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return null;
  }

  const lower = cleaned.toLowerCase();
  const hasIdrMarker =
    /\b(?:rp\.?|idr|ribu|rb|juta|jt|goceng|ceban|noban|goban|cepek|seceng)\b/i.test(cleaned);
  const hasUsdDecimal = !hasIdrMarker && /\b\d+\.\d{1,2}\b/.test(cleaned);
  const isUsd =
    cleaned.includes('$') || /\b(?:usd|dollar|dollars|bucks)\b/i.test(cleaned) || hasUsdDecimal;

  let amountMinor: number | null = null;
  let matchedAmountToken = '';

  const scaledMatch = /(?:\$|rp\.?|idr)?\s*([0-9]+(?:[.,][0-9]+)?)\s*(ribu|rb|k|juta|jt|m)\b/i.exec(
    cleaned,
  );
  if (scaledMatch?.[1] && scaledMatch[2]) {
    amountMinor = parseMultiplierAmount(scaledMatch[1], scaledMatch[2], isUsd);
    matchedAmountToken = scaledMatch[0];
  }

  if (amountMinor === null) {
    for (const [word, value] of Object.entries(SLANG_FIXED_WORDS)) {
      const regex = new RegExp(`\\b${word}\\b`, 'i');
      const match = regex.exec(cleaned);
      if (match) {
        amountMinor = value;
        matchedAmountToken = match[0];
        break;
      }
    }
  }

  if (amountMinor === null) {
    const plainMatch = /(?:\$|rp\.?|idr)?\s*([0-9]+(?:[.,][0-9]+)*)/i.exec(cleaned);
    if (plainMatch?.[1]) {
      if (isUsd) {
        amountMinor = parseMultiplierAmount(plainMatch[1], '', true);
      } else {
        const digits = plainMatch[1].replace(/[.,]00$/, '').replace(/[^0-9]/g, '');
        const parsed = Number.parseInt(digits, 10);
        if (Number.isSafeInteger(parsed) && parsed > 0) {
          amountMinor = parsed;
        }
      }
      matchedAmountToken = plainMatch[0];
    }
  }

  if (amountMinor === null || amountMinor <= 0) {
    return null;
  }

  let txType: TxType = 'expense';
  if (TRANSFER_KEYWORDS.some((kw) => lower.includes(kw))) {
    txType = 'transfer';
  } else if (INCOME_KEYWORDS.some((kw) => lower.includes(kw))) {
    txType = 'income';
  }

  let walletHint: string | null = null;
  for (const w of WALLET_HINT_WORDS) {
    if (new RegExp(`\\b${w}\\b`, 'i').test(lower)) {
      walletHint = w;
      break;
    }
  }

  const note = cleaned
    .replace(matchedAmountToken, ' ')
    .replace(/\b(?:pakai|via|dengan|ke|masuk|using|with|cash|tunai)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    txType,
    amountMinor,
    currencyCode: isUsd ? 'USD' : 'IDR',
    walletHint,
    note: note || cleaned,
    rawTranscript: cleaned,
  };
}
