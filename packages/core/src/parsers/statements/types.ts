import type { TxType } from '../../types/domain';

export interface ImportedStatementRow {
  readonly rowIndex: number;
  readonly occurredAt: string;
  readonly type: TxType;
  readonly amountMinor: number;
  readonly currencyCode: string;
  readonly description: string;
  readonly dedupeHash: string;
  readonly bankTag: string;
}

export interface ExportableLedgerRow {
  readonly id: string;
  readonly occurredAt: string;
  readonly walletName: string;
  readonly categoryName: string;
  readonly type: TxType;
  readonly amountMinor: number;
  readonly feeMinor: number;
  readonly currencyCode: string;
  readonly merchantName: string;
  readonly note: string;
  readonly source: string;
}

export function computeStatementDedupeHash(params: {
  readonly occurredAt: string;
  readonly type: TxType;
  readonly amountMinor: number;
  readonly description: string;
}): string {
  const canonical = `${params.occurredAt.slice(0, 10)}|${params.type}|${params.amountMinor}|${params.description.trim().toLowerCase()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i += 1) {
    const code = canonical.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `stmt_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function normalizeStatementDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return `${trimmed.slice(0, 10)}T00:00:00.000Z`;
  }
  const slashMatch = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(trimmed);
  if (slashMatch?.[1] && slashMatch[2] && slashMatch[3]) {
    const dd = slashMatch[1].padStart(2, '0');
    const mm = slashMatch[2].padStart(2, '0');
    const yyyy = slashMatch[3].length === 2 ? `20${slashMatch[3]}` : slashMatch[3];
    return `${yyyy}-${mm}-${dd}T00:00:00.000Z`;
  }
  return null;
}

export function normalizeStatementAmountMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(/[RpIDRidr+\s]/g, '');
  if (!cleaned) return null;
  const unsigned = cleaned.replace(/^-/, '').replace(/[.,]00$/, '');
  const digits = unsigned.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const val = Number.parseInt(digits, 10);
  return Number.isSafeInteger(val) && val > 0 ? val : null;
}
