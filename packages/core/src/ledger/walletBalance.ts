import { assertSafeMinorAmount } from '../math/rounding';
import type { TxType } from '../types/domain';

export type AdjustmentDirection = 'in' | 'out';

export interface WalletLedgerTransaction {
  readonly id: string;
  readonly walletId: string;
  readonly counterpartyWalletId?: string | null;
  readonly type: TxType;
  readonly amountMinor: number;
  readonly feeMinor?: number;
  readonly adjustmentDirection?: AdjustmentDirection | null;
  // Receivables funded out of this wallet on a Split Bill so wallet cashflow reflects total paid.
  readonly splitBillAdvanceMinor?: number;
  readonly deletedAt?: string | null;
}

export interface WalletDebtRepayment {
  readonly walletId: string;
  readonly kind: 'debt' | 'receivable';
  readonly amountMinor: number;
  readonly deletedAt?: string | null;
}

// Always recompute wallet balances from opening_balance + non-deleted ledger flows (ADR-03 / KI-08).
export function recomputeWalletBalance(params: {
  walletId: string;
  openingBalanceMinor: number;
  transactions: readonly WalletLedgerTransaction[];
  debtRepayments?: readonly WalletDebtRepayment[];
}): number {
  assertSafeMinorAmount(params.openingBalanceMinor, 'openingBalanceMinor');
  let balance = params.openingBalanceMinor;

  for (const tx of params.transactions) {
    if (tx.deletedAt) continue;
    assertSafeMinorAmount(tx.amountMinor, 'amountMinor');
    const feeMinor = tx.feeMinor ?? 0;
    assertSafeMinorAmount(feeMinor, 'feeMinor');
    const advanceMinor = tx.splitBillAdvanceMinor ?? 0;
    assertSafeMinorAmount(advanceMinor, 'splitBillAdvanceMinor');

    if (tx.type === 'expense') {
      if (tx.walletId === params.walletId) {
        balance -= tx.amountMinor + feeMinor + advanceMinor;
      }
      continue;
    }

    if (tx.type === 'income') {
      if (tx.walletId === params.walletId) {
        balance += tx.amountMinor - feeMinor;
      }
      continue;
    }

    if (tx.type === 'transfer') {
      if (tx.walletId === params.walletId) {
        balance -= tx.amountMinor + feeMinor;
      }
      if (tx.counterpartyWalletId === params.walletId) {
        balance += tx.amountMinor;
      }
      continue;
    }

    if (tx.type === 'adjustment' && tx.walletId === params.walletId) {
      const direction = tx.adjustmentDirection ?? 'in';
      balance += direction === 'out' ? -tx.amountMinor : tx.amountMinor;
    }
  }

  for (const repayment of params.debtRepayments ?? []) {
    if (repayment.deletedAt || repayment.walletId !== params.walletId) continue;
    assertSafeMinorAmount(repayment.amountMinor, 'repayment.amountMinor');
    balance += repayment.kind === 'receivable' ? repayment.amountMinor : -repayment.amountMinor;
  }

  return assertSafeMinorAmount(balance, 'recomputedBalanceMinor');
}

export function computeReconciliationDelta(
  currentComputedBalanceMinor: number,
  actualPhysicalBalanceMinor: number,
): {
  readonly deltaMinor: number;
  readonly direction: AdjustmentDirection;
  readonly adjustmentAmountMinor: number;
} {
  assertSafeMinorAmount(currentComputedBalanceMinor, 'currentComputedBalanceMinor');
  assertSafeMinorAmount(actualPhysicalBalanceMinor, 'actualPhysicalBalanceMinor');
  const deltaMinor = actualPhysicalBalanceMinor - currentComputedBalanceMinor;
  return {
    deltaMinor,
    direction: deltaMinor >= 0 ? 'in' : 'out',
    adjustmentAmountMinor: Math.abs(deltaMinor),
  };
}
