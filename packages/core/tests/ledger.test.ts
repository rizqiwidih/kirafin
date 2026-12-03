import { describe, expect, it } from 'vitest';
import {
  computeReconciliationDelta,
  matchInternalTransfers,
  recomputeWalletBalance,
} from '../src/index';

describe('ledger/walletBalance', () => {
  it('recomputes wallet balance deterministically across expenses, income, transfers, fees, splits, repayments, and reconciliations', () => {
    const bcaId = 'w-bca';
    const gopayId = 'w-gopay';

    const bcaBalance = recomputeWalletBalance({
      walletId: bcaId,
      openingBalanceMinor: 5_000_000,
      transactions: [
        { id: 't1', walletId: bcaId, type: 'income', amountMinor: 3_000_000 },
        {
          id: 't2',
          walletId: bcaId,
          type: 'expense',
          amountMinor: 100_000,
          splitBillAdvanceMinor: 200_000,
        },
        {
          id: 't3',
          walletId: bcaId,
          counterpartyWalletId: gopayId,
          type: 'transfer',
          amountMinor: 500_000,
          feeMinor: 2500,
        },
        {
          id: 't4',
          walletId: bcaId,
          type: 'adjustment',
          amountMinor: 12_500,
          adjustmentDirection: 'out',
        },
        {
          id: 't5',
          walletId: bcaId,
          type: 'expense',
          amountMinor: 999_000,
          deletedAt: '2026-12-03T00:00:00Z',
        },
      ],
      debtRepayments: [{ walletId: bcaId, kind: 'receivable', amountMinor: 100_000 }],
    });

    // 5,000,000 + 3,000,000 - (100,000 + 200,000) - (500,000 + 2,500) - 12,500 + 100,000 = 7,285,000
    expect(bcaBalance).toBe(7_285_000);

    const gopayBalance = recomputeWalletBalance({
      walletId: gopayId,
      openingBalanceMinor: 100_000,
      transactions: [
        {
          id: 't3',
          walletId: bcaId,
          counterpartyWalletId: gopayId,
          type: 'transfer',
          amountMinor: 500_000,
          feeMinor: 2500,
        },
      ],
    });
    expect(gopayBalance).toBe(600_000);
  });

  it('computes quick reconciliation delta cleanly', () => {
    expect(computeReconciliationDelta(500_000, 487_500)).toEqual({
      deltaMinor: -12_500,
      direction: 'out',
      adjustmentAmountMinor: 12_500,
    });
    expect(computeReconciliationDelta(500_000, 520_000)).toEqual({
      deltaMinor: 20_000,
      direction: 'in',
      adjustmentAmountMinor: 20_000,
    });
  });
});

describe('parsers/transferMatcher', () => {
  it('matches opposite flows within 15 minutes with exact or fee-adjusted tolerance', () => {
    const suggestions = matchInternalTransfers([
      {
        id: 'tx-out',
        workspaceId: 'ws-1',
        walletId: 'w-bca',
        type: 'expense',
        baseAmountMinor: 502_500,
        occurredAt: '2026-12-03T04:00:00Z',
      },
      {
        id: 'tx-in',
        workspaceId: 'ws-1',
        walletId: 'w-gopay',
        type: 'income',
        baseAmountMinor: 500_000,
        occurredAt: '2026-12-03T04:05:00Z',
      },
      {
        id: 'tx-late',
        workspaceId: 'ws-1',
        walletId: 'w-ovo',
        type: 'income',
        baseAmountMinor: 502_500,
        occurredAt: '2026-12-03T05:00:00Z',
      },
    ]);

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      outflowTxId: 'tx-out',
      inflowTxId: 'tx-in',
      transferAmountMinor: 500_000,
      impliedFeeMinor: 2500,
    });
  });
});
