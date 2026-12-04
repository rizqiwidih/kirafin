import { describe, expect, it } from 'vitest';
import { duplicateSignature, findDuplicateSuggestions } from '../src/planning/duplicates';

const tx = {
  id: 't1',
  amountMinor: 50_000,
  occurredAt: '2026-12-04T10:00:00Z',
  walletId: 'w1',
  merchantName: 'KOPI',
};
const sig = duplicateSignature(tx);
const pair = { first: tx, second: { ...tx, id: 't2' }, signature: sig };

describe('duplicate suggestions', () => {
  it('signature ignores case and whitespace in merchant', () => {
    expect(duplicateSignature({ ...tx, merchantName: '  kopi  ' })).toBe(sig);
  });

  it('returns a dismissed pair only when the signature changes', () => {
    expect(findDuplicateSuggestions([pair], new Set([sig]))).toHaveLength(0);
    expect(
      findDuplicateSuggestions(
        [{ ...pair, second: { ...pair.second, amountMinor: 51_000 } }],
        new Set([sig]),
      ),
    ).toHaveLength(1);
  });

  it('pairs matching raw transactions and skips dismissed signatures', () => {
    expect(findDuplicateSuggestions([tx, { ...tx, id: 't2' }], new Set())).toHaveLength(1);
    expect(findDuplicateSuggestions([tx, { ...tx, id: 't2' }], new Set([sig]))).toHaveLength(0);
  });
});
