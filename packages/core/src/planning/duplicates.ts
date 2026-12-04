export interface Tx {
  readonly id: string;
  readonly amountMinor: number;
  readonly occurredAt: string;
  readonly walletId: string;
  readonly merchantName: string | null;
}

export interface DuplicatePair {
  readonly first: Tx;
  readonly second: Tx;
  readonly signature: string;
}

export function duplicateSignature(tx: Tx): string {
  const merchant = (tx.merchantName ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `${tx.walletId}|${tx.amountMinor}|${tx.occurredAt.slice(0, 10)}|${merchant}`;
}

export function findDuplicateSuggestions(
  items: readonly (Tx | DuplicatePair)[],
  dismissed: ReadonlySet<string>,
): DuplicatePair[] {
  const pairs: DuplicatePair[] = [];

  for (const item of items) {
    if ('first' in item) {
      const signature = duplicateSignature(item.second);
      if (!dismissed.has(signature)) {
        pairs.push({ ...item, signature });
      }
    }
  }
  if (pairs.length > 0) {
    return pairs;
  }

  const buckets = new Map<string, Tx[]>();
  for (const item of items) {
    if ('first' in item) continue;
    const signature = duplicateSignature(item);
    const bucket = buckets.get(signature) ?? [];
    bucket.push(item);
    buckets.set(signature, bucket);
  }

  for (const [signature, bucket] of buckets) {
    if (dismissed.has(signature) || bucket.length < 2) continue;
    for (let index = 0; index + 1 < bucket.length; index += 1) {
      const first = bucket[index];
      const second = bucket[index + 1];
      if (first && second) {
        pairs.push({ first, second, signature });
      }
    }
  }
  return pairs;
}
