import { mapRecordToSnakeCase, type SyncOutboxMutation } from '@kirafin/core';

export interface SyncTransport {
  upsertRow: (
    tableName: string,
    snakePayload: Record<string, unknown>,
  ) => Promise<{ ok: boolean; status: number; errorMessage?: string }>;
  fetchDelta: (
    tableName: string,
    workspaceId: string,
    sinceIso: string,
  ) => Promise<Record<string, unknown>[]>;
}

export interface PushOutboxResult {
  readonly pushedCount: number;
  readonly conflictCount: number;
  readonly failedCount: number;
}

export async function runOutboxPushWithTransport(params: {
  mutations: readonly SyncOutboxMutation[];
  transport: SyncTransport;
  onMutationAcked: (mutationId: string) => Promise<void> | void;
  onMutationFailed: (
    mutationId: string,
    errorMessage: string,
    retryCount: number,
  ) => Promise<void> | void;
}): Promise<PushOutboxResult> {
  const seenMutationIds = new Set<string>();
  let pushedCount = 0;
  let conflictCount = 0;
  let failedCount = 0;

  for (const mutation of params.mutations) {
    // Idempotency guard ensures duplicate queued mutation IDs are never sent twice.
    if (seenMutationIds.has(mutation.mutationId)) {
      await params.onMutationAcked(mutation.mutationId);
      continue;
    }
    seenMutationIds.add(mutation.mutationId);

    let parsedPayload: Record<string, unknown>;
    try {
      parsedPayload = JSON.parse(mutation.payloadJson) as Record<string, unknown>;
    } catch {
      failedCount += 1;
      await params.onMutationFailed(
        mutation.mutationId,
        'Corrupt outbox payload',
        mutation.retryCount + 1,
      );
      continue;
    }
    const snakePayload = mapRecordToSnakeCase(parsedPayload);
    const res = await params.transport.upsertRow(mutation.tableName, snakePayload);

    if (res.ok) {
      pushedCount += 1;
      await params.onMutationAcked(mutation.mutationId);
      continue;
    }

    if (res.status === 403 || res.status === 401 || res.status === 409) {
      // Isolate RLS/role-downgrade conflicts so subsequent valid mutations and delta pulls are never blocked.
      conflictCount += 1;
      await params.onMutationFailed(
        mutation.mutationId,
        res.errorMessage ?? `Sync conflict (${res.status})`,
        mutation.retryCount + 1,
      );
      continue;
    }

    failedCount += 1;
    await params.onMutationFailed(
      mutation.mutationId,
      res.errorMessage ?? `Network error (${res.status})`,
      mutation.retryCount + 1,
    );
  }

  return { pushedCount, conflictCount, failedCount };
}
