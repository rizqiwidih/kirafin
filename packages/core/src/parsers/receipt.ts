import type { TxType } from '../types/domain';
import { parseIndonesianCurrencyAmount } from './notifications/engine';

export interface ParsedReceiptOrTransferDraft {
  readonly kind: 'receipt' | 'transfer_proof';
  readonly txType: TxType;
  readonly merchantName: string | null;
  readonly totalMinor: number;
  readonly adminFeeMinor: number;
  readonly currencyCode: string;
  readonly occurredDate: string | null;
  readonly referenceCode: string | null;
  readonly dedupeHash: string;
  readonly lines: readonly string[];
}

const TOTAL_LINE_PATTERNS = [
  /(?:grand\s*total|total\s*bayar|total\s*tagihan|jumlah\s*transfer|total\s*transaksi|total)\s*[:=]?\s*(?:Rp\.?|IDR)?\s*([0-9][0-9.,]*)(?:,-)?/i,
  /(?:nominal|amount)\s*[:=]?\s*(?:Rp\.?|IDR)?\s*([0-9][0-9.,]*)(?:,-)?/i,
];

const EXCLUDED_SUMMARY_KEYWORDS = [
  'subtotal',
  'sub total',
  'diskon',
  'discount',
  'potongan',
  'tunai',
  'cash',
  'kembalian',
  'kembali',
  'change',
  'ppn',
  'dpp',
  'tax',
];

const ADMIN_FEE_PATTERN =
  /(?:biaya\s*admin|admin\s*fee|biaya\s*layanan|service\s*fee)\s*[:=]?\s*(?:Rp\.?|IDR)?\s*([0-9][0-9.,]*)(?:,-)?/i;

const TRANSFER_PROOF_KEYWORDS = [
  'transfer berhasil',
  'bi-fast',
  'bukti transaksi',
  'berita transfer',
  'rekening tujuan',
  'bank tujuan',
  'pembayaran qris berhasil',
];

const DATE_PATTERN = /(\d{2}[/-]\d{2}[/-]\d{4}|\d{4}[/-]\d{2}[/-]\d{2})/;
const REF_PATTERN = /(?:ref(?:\.|erensi)?|no\.?\s*ref|id\s*transaksi)\s*[:#]?\s*([A-Z0-9-]{6,32})/i;

function computeReceiptDedupeHash(normalizedText: string, totalMinor: number): string {
  const payload = `${normalizedText.toLowerCase()}|${totalMinor}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `rcpt_${hash.toString(16).padStart(8, '0')}_${totalMinor}`;
}

export function parseLocalReceiptOrTransferText(
  rawOcrText: string,
): ParsedReceiptOrTransferDraft | null {
  const lines = rawOcrText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return null;
  }

  const normalizedBlock = lines.join('\n');
  const lowerBlock = normalizedBlock.toLowerCase();
  const isTransferProof = TRANSFER_PROOF_KEYWORDS.some((kw) => lowerBlock.includes(kw));

  let adminFeeMinor = 0;
  for (const line of lines) {
    const feeMatch = ADMIN_FEE_PATTERN.exec(line);
    if (feeMatch?.[1]) {
      const fee = parseIndonesianCurrencyAmount(feeMatch[1]);
      if (fee && fee > 0 && fee < 1_000_000) {
        adminFeeMinor = fee;
        break;
      }
    }
  }

  // Prefer explicit grand total lines while skipping subtotal, discount, tax, and cash-change lines.
  let totalMinor: number | null = null;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i] ?? '';
    const lowerLine = line.toLowerCase();
    const isIgnoredSummary = EXCLUDED_SUMMARY_KEYWORDS.some((kw) => lowerLine.includes(kw));
    if (isIgnoredSummary || ADMIN_FEE_PATTERN.test(line)) {
      continue;
    }

    for (const pattern of TOTAL_LINE_PATTERNS) {
      const match = pattern.exec(line);
      if (match?.[1]) {
        const parsed = parseIndonesianCurrencyAmount(match[1]);
        if (parsed && parsed > 0) {
          totalMinor = parsed;
          break;
        }
      }
    }
    if (totalMinor !== null) {
      break;
    }
  }

  // Fallback to largest valid currency token if label line broke across OCR blocks.
  if (totalMinor === null) {
    const moneyMatches = normalizedBlock.match(/(?:Rp\.?|IDR)\s*[0-9][0-9.,]*/gi) ?? [];
    let bestAmount = 0;
    for (const token of moneyMatches) {
      const parsed = parseIndonesianCurrencyAmount(token);
      if (parsed && parsed > bestAmount) {
        bestAmount = parsed;
      }
    }
    if (bestAmount > 0) {
      totalMinor = bestAmount;
    }
  }

  if (totalMinor === null || totalMinor <= 0) {
    return null;
  }

  const recipientMatch =
    /\b(?:penerima|ke|merchant|toko)\b\s*[:=]?\s*([A-Za-z0-9 .&/_-]{2,50})/i.exec(normalizedBlock);
  const firstMeaningfulLine = lines.find(
    (line) => !/^(?:bukti|struk|receipt|selamat|terima kasih|jl\.|no\.|ref)/i.test(line),
  );
  const merchantName = (recipientMatch?.[1] ?? firstMeaningfulLine ?? null)?.slice(0, 60) ?? null;

  const dateMatch = DATE_PATTERN.exec(normalizedBlock);
  const refMatch = REF_PATTERN.exec(normalizedBlock);

  return {
    kind: isTransferProof ? 'transfer_proof' : 'receipt',
    txType: isTransferProof ? 'transfer' : 'expense',
    merchantName,
    totalMinor,
    adminFeeMinor,
    currencyCode: 'IDR',
    occurredDate: dateMatch?.[1] ?? null,
    referenceCode: refMatch?.[1] ?? null,
    dedupeHash: computeReceiptDedupeHash(normalizedBlock, totalMinor),
    lines,
  };
}
