import { allocateExactShares, assertSafeMinorAmount } from '../math/rounding';

export interface TransactionSplitPart {
  readonly categoryId: string;
  readonly amountMinor: number;
  readonly note?: string | null;
}

export function validateTransactionSplits(
  parentAmountMinor: number,
  splits: readonly TransactionSplitPart[],
):
  | { readonly valid: true; readonly totalMinor: number }
  | { readonly valid: false; readonly reason: string } {
  assertSafeMinorAmount(parentAmountMinor, 'parentAmountMinor');
  if (parentAmountMinor <= 0) {
    return { valid: false, reason: 'Parent transaction amount must be positive' };
  }
  if (splits.length < 2) {
    return { valid: false, reason: 'Split transaction requires at least 2 category rows' };
  }

  let total = 0;
  for (const split of splits) {
    if (!Number.isSafeInteger(split.amountMinor) || split.amountMinor <= 0) {
      return { valid: false, reason: 'Every split row amount must be a positive safe integer' };
    }
    total += split.amountMinor;
  }

  if (total !== parentAmountMinor) {
    return {
      valid: false,
      reason: `Split sum (${total}) does not equal parent amount (${parentAmountMinor})`,
    };
  }

  return { valid: true, totalMinor: total };
}

export type SplitBillMode = 'equal' | 'exact' | 'percentage';

export interface SplitBillParticipantInput {
  readonly id: string;
  readonly name: string;
  readonly isPayer?: boolean;
  readonly exactAmountMinor?: number;
  readonly percentageBps?: number;
}

export interface SplitBillReceivableItem {
  readonly participantId: string;
  readonly personName: string;
  readonly amountMinor: number;
}

export interface SplitBillPlan {
  readonly totalBillMinor: number;
  readonly payerExpenseMinor: number;
  readonly advanceMinor: number;
  readonly receivables: readonly SplitBillReceivableItem[];
}

export function buildSplitBillPlan(params: {
  totalBillMinor: number;
  mode: SplitBillMode;
  participants: readonly SplitBillParticipantInput[];
}): SplitBillPlan {
  assertSafeMinorAmount(params.totalBillMinor, 'totalBillMinor');
  if (params.totalBillMinor <= 0) {
    throw new RangeError('totalBillMinor must be positive');
  }
  if (params.participants.length < 2) {
    throw new RangeError('Split bill requires at least 2 participants');
  }

  const payerIndex = params.participants.findIndex((p) => p.isPayer);
  if (payerIndex === -1) {
    throw new Error('Split bill requires one participant marked as isPayer');
  }

  let allocatedAmounts: number[];

  if (params.mode === 'equal') {
    allocatedAmounts = allocateExactShares(params.totalBillMinor, params.participants.length);
  } else if (params.mode === 'exact') {
    allocatedAmounts = params.participants.map((p) => {
      const amount = p.exactAmountMinor ?? -1;
      assertSafeMinorAmount(amount, 'exactAmountMinor');
      if (amount < 0) {
        throw new RangeError(`Participant "${p.name}" exactAmountMinor cannot be negative`);
      }
      return amount;
    });
    const exactSum = allocatedAmounts.reduce((sum, v) => sum + v, 0);
    if (exactSum !== params.totalBillMinor) {
      throw new Error(
        `Exact split amounts sum (${exactSum}) must equal totalBillMinor (${params.totalBillMinor})`,
      );
    }
  } else {
    const bpsWeights = params.participants.map((p) => {
      const bps = p.percentageBps ?? -1;
      if (!Number.isSafeInteger(bps) || bps < 0) {
        throw new RangeError(`Participant "${p.name}" percentageBps must be >= 0`);
      }
      return bps;
    });
    const bpsSum = bpsWeights.reduce((sum, w) => sum + w, 0);
    if (bpsSum !== 10000) {
      throw new Error(`Split percentages must sum to 10000 bps (100%), received ${bpsSum}`);
    }
    allocatedAmounts = allocateExactShares(params.totalBillMinor, bpsWeights);
  }

  const payerExpenseMinor = allocatedAmounts[payerIndex] ?? 0;
  const receivables: SplitBillReceivableItem[] = [];

  for (let i = 0; i < params.participants.length; i += 1) {
    if (i === payerIndex) continue;
    const participant = params.participants[i];
    const share = allocatedAmounts[i] ?? 0;
    if (participant && share > 0) {
      receivables.push({
        participantId: participant.id,
        personName: participant.name.trim(),
        amountMinor: share,
      });
    }
  }

  const advanceMinor = receivables.reduce((sum, r) => sum + r.amountMinor, 0);

  return {
    totalBillMinor: params.totalBillMinor,
    payerExpenseMinor,
    advanceMinor,
    receivables,
  };
}
