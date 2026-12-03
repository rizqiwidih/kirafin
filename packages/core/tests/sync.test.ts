import { describe, expect, it } from 'vitest';
import {
  generateInviteCode,
  mapRecordToCamelCase,
  mapRecordToSnakeCase,
  recomputeWalletBalance,
  shouldAcceptIncomingRecord,
} from '../src/index';

describe('sync/lww and PostgREST mapping', () => {
  it('resolves LWW conflicts monotonically with device-id tie breaker', () => {
    const local = { updatedAt: '2026-12-03T06:00:00.000Z', updatedByDeviceId: 'dev-a' };

    expect(shouldAcceptIncomingRecord(null, local)).toBe(true);
    expect(
      shouldAcceptIncomingRecord(local, {
        updatedAt: '2026-12-03T06:00:05.000Z',
        updatedByDeviceId: 'dev-b',
      }),
    ).toBe(true);
    expect(
      shouldAcceptIncomingRecord(local, {
        updatedAt: '2026-12-03T05:59:59.000Z',
        updatedByDeviceId: 'dev-z',
      }),
    ).toBe(false);
    expect(
      shouldAcceptIncomingRecord(local, {
        updatedAt: '2026-12-03T06:00:00.000Z',
        updatedByDeviceId: 'dev-b',
      }),
    ).toBe(true);
  });

  it('round-trips camelCase and snake_case PostgREST records cleanly', () => {
    const camel = {
      workspaceId: 'ws-1',
      amountMinor: 45_000,
      updatedByDeviceId: 'mobile-1',
    };
    const snake = mapRecordToSnakeCase(camel);
    expect(snake).toEqual({
      workspace_id: 'ws-1',
      amount_minor: 45_000,
      updated_by_device_id: 'mobile-1',
    });
    expect(mapRecordToCamelCase(snake)).toEqual(camel);
  });

  it('preserves concurrent spouse spending balance across offline sync merges', () => {
    const balance = recomputeWalletBalance({
      walletId: 'shared-wallet',
      openingBalanceMinor: 5_000_000,
      transactions: [
        { id: 'tx-spouse-1', walletId: 'shared-wallet', type: 'expense', amountMinor: 120_000 },
        { id: 'tx-spouse-2', walletId: 'shared-wallet', type: 'expense', amountMinor: 85_000 },
      ],
    });
    expect(balance).toBe(4_795_000);
  });

  it('generates KRF-XXXXXX invite codes without ambiguous characters', () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^KRF-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });
});
