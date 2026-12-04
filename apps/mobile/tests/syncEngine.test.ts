import type { SyncOutboxMutation } from '@kirafin/core';
import { describe, expect, it } from 'vitest';
import {
  isMissingRemoteTableError,
  normalizeCloudMemberRole,
  runOutboxPushWithTransport,
  type SyncTransport,
} from '../src/services/outboxPush';

describe('@kirafin/mobile outbox push idempotency and conflict isolation', () => {
  it('deduplicates identical mutationIds and isolates 403 RLS role-downgrade errors', async () => {
    const sentIds: string[] = [];
    const ackedIds: string[] = [];
    const failed: Array<{ id: string; msg: string; retry: number }> = [];

    const transport: SyncTransport = {
      async upsertRow(_table, payload) {
        const id = String(payload.id);
        if (id === 'tx-forbidden') {
          return { ok: false, status: 403, errorMessage: 'RLS violation for viewer' };
        }
        sentIds.push(id);
        return { ok: true, status: 200 };
      },
      async fetchDelta() {
        return [];
      },
    };

    const m1: SyncOutboxMutation = {
      mutationId: '0195a000-0000-7000-8000-000000000901',
      workspaceId: '0195a000-0000-7000-8000-000000000001',
      tableName: 'transactions',
      recordId: '0195a000-0000-7000-8000-000000000801',
      operation: 'upsert',
      payloadJson: JSON.stringify({ id: 'tx-1', amountMinor: 10000 }),
      createdAt: '2026-12-03T06:00:00Z',
      retryCount: 0,
      lastError: null,
    };

    const mConflict: SyncOutboxMutation = {
      ...m1,
      mutationId: '0195a000-0000-7000-8000-000000000902',
      recordId: '0195a000-0000-7000-8000-000000000802',
      payloadJson: JSON.stringify({ id: 'tx-forbidden', amountMinor: 20000 }),
    };

    const result = await runOutboxPushWithTransport({
      mutations: [m1, m1, mConflict],
      transport,
      onMutationAcked: (id) => {
        ackedIds.push(id);
      },
      onMutationFailed: (id, msg, retry) => {
        failed.push({ id, msg, retry });
      },
    });

    expect(sentIds).toEqual(['tx-1']);
    expect(ackedIds).toHaveLength(2);
    expect(result).toEqual({ pushedCount: 1, conflictCount: 1, failedCount: 0 });
    expect(failed[0]?.msg).toContain('RLS violation');
    expect(failed[0]?.retry).toBe(1);
  });

  it('normalizes legacy cloud member roles and detects unmigrated schema errors', () => {
    expect(normalizeCloudMemberRole('owner')).toBe('owner');
    expect(normalizeCloudMemberRole('admin')).toBe('owner');
    expect(normalizeCloudMemberRole('member')).toBe('member');
    expect(normalizeCloudMemberRole('co_admin')).toBe('member');
    expect(normalizeCloudMemberRole('child')).toBe('member');
    expect(normalizeCloudMemberRole('viewer')).toBe('member');

    expect(
      isMissingRemoteTableError(
        new Error("Could not find the table 'public.couple_loans' in the schema cache (PGRST205)"),
      ),
    ).toBe(true);
    expect(isMissingRemoteTableError(new Error('network timeout'))).toBe(false);
  });
});
