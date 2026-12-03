import { assertSafeMinorAmount } from '../math/rounding';
import type { TxType } from '../types/domain';

export interface TransferCandidateTx {
  readonly id: string;
  readonly workspaceId: string;
  readonly walletId: string;
  readonly type: TxType;
  readonly baseAmountMinor: number;
  readonly occurredAt: string;
  readonly transferGroupId?: string | null;
  readonly deletedAt?: string | null;
}

export interface TransferMatchSuggestion {
  readonly outflowTxId: string;
  readonly inflowTxId: string;
  readonly sourceWalletId: string;
  readonly targetWalletId: string;
  readonly transferAmountMinor: number;
  readonly impliedFeeMinor: number;
  readonly timeDeltaMs: number;
}

export interface TransferMatcherOptions {
  readonly maxWindowMs?: number;
  readonly allowedFeesMinor?: readonly number[];
}

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_ALLOWED_FEES = [0, 2500, 6500];

export function matchInternalTransfers(
  transactions: readonly TransferCandidateTx[],
  options: TransferMatcherOptions = {},
): TransferMatchSuggestion[] {
  const maxWindowMs = options.maxWindowMs ?? DEFAULT_WINDOW_MS;
  const allowedFees = new Set(options.allowedFeesMinor ?? DEFAULT_ALLOWED_FEES);

  const eligibleOutflows = transactions.filter(
    (tx) => !tx.deletedAt && !tx.transferGroupId && tx.type === 'expense',
  );
  const eligibleInflows = transactions.filter(
    (tx) => !tx.deletedAt && !tx.transferGroupId && tx.type === 'income',
  );

  const usedInflowIds = new Set<string>();
  const matches: TransferMatchSuggestion[] = [];

  for (const outflow of eligibleOutflows) {
    assertSafeMinorAmount(outflow.baseAmountMinor, 'outflow.baseAmountMinor');
    const outMs = Date.parse(outflow.occurredAt);
    if (Number.isNaN(outMs)) continue;

    let bestCandidate: { inflow: TransferCandidateTx; feeMinor: number; deltaMs: number } | null =
      null;

    for (const inflow of eligibleInflows) {
      if (usedInflowIds.has(inflow.id)) continue;
      if (inflow.workspaceId !== outflow.workspaceId) continue;
      if (inflow.walletId === outflow.walletId) continue;

      assertSafeMinorAmount(inflow.baseAmountMinor, 'inflow.baseAmountMinor');
      const inMs = Date.parse(inflow.occurredAt);
      if (Number.isNaN(inMs)) continue;

      const deltaMs = Math.abs(inMs - outMs);
      if (deltaMs > maxWindowMs) continue;

      const feeDiff = outflow.baseAmountMinor - inflow.baseAmountMinor;
      if (feeDiff < 0 || !allowedFees.has(feeDiff)) continue;

      if (
        !bestCandidate ||
        feeDiff < bestCandidate.feeMinor ||
        (feeDiff === bestCandidate.feeMinor && deltaMs < bestCandidate.deltaMs)
      ) {
        bestCandidate = { inflow, feeMinor: feeDiff, deltaMs };
      }
    }

    if (bestCandidate) {
      usedInflowIds.add(bestCandidate.inflow.id);
      matches.push({
        outflowTxId: outflow.id,
        inflowTxId: bestCandidate.inflow.id,
        sourceWalletId: outflow.walletId,
        targetWalletId: bestCandidate.inflow.walletId,
        transferAmountMinor: bestCandidate.inflow.baseAmountMinor,
        impliedFeeMinor: bestCandidate.feeMinor,
        timeDeltaMs: bestCandidate.deltaMs,
      });
    }
  }

  return matches;
}
