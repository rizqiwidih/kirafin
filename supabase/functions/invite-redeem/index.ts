import { handleCorsPreflight } from '../_shared/cors.ts';
import { jsonError, jsonOk } from '../_shared/errors.ts';
import {
  createServiceClient,
  getAuthenticatedUserId,
  type ServiceClient,
} from '../_shared/supabaseAdmin';

interface InviteRow {
  id: string;
  workspace_id: string;
  invite_code: string;
  expires_at: string;
  max_uses: number;
  used_count: number;
  revoked_at: string | null;
}

const INVITE_COLUMNS =
  'id, workspace_id, invite_code, expires_at, max_uses, used_count, revoked_at';

function validateInviteActive(invite: InviteRow | null, nowMs: number): string | null {
  if (!invite) return 'Invite code not found.';
  if (invite.revoked_at) return 'This invite code has been revoked.';
  if (Date.parse(invite.expires_at) <= nowMs) return 'This invite code has expired.';
  if (invite.used_count >= invite.max_uses) return 'This invite code has reached its usage limit.';
  return null;
}

async function isWorkspaceDeleted(
  adminClient: ServiceClient,
  workspaceId: string,
): Promise<boolean> {
  const { data } = await adminClient
    .from('workspaces')
    .select('deleted_at')
    .eq('id', workspaceId)
    .maybeSingle<{ deleted_at: string | null }>();
  return !data || data.deleted_at !== null;
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    const adminClient = createServiceClient();

    if (req.method === 'GET') {
      const url = new URL(req.url);
      const code = url.searchParams.get('code')?.trim().toUpperCase();
      if (!code) {
        return jsonError(400, 'VALIDATION_ERROR', 'Query parameter code is required.');
      }

      const { data: invite, error } = await adminClient
        .from('workspace_invites')
        .select(INVITE_COLUMNS)
        .eq('invite_code', code)
        .maybeSingle<InviteRow>();

      if (error) {
        return jsonError(500, 'INTERNAL_ERROR', error.message, true);
      }

      const invalidReason = validateInviteActive(invite, Date.now());
      if (invalidReason || !invite) {
        return jsonError(404, 'INVITE_EXPIRED', invalidReason ?? 'Invite unavailable.');
      }

      const { data: workspace } = await adminClient
        .from('workspaces')
        .select('name, type, deleted_at')
        .eq('id', invite.workspace_id)
        .maybeSingle<{ name: string; type: string; deleted_at: string | null }>();

      if (!workspace || workspace.deleted_at) {
        return jsonError(404, 'INVITE_EXPIRED', 'This workspace is no longer available.');
      }

      return jsonOk({
        workspace_id: invite.workspace_id,
        workspace_name: workspace?.name ?? 'Shared Workspace',
        workspace_type: workspace?.type ?? 'family',
        role: 'member',
        expires_at: invite.expires_at,
      });
    }

    if (req.method === 'POST') {
      const userId = await getAuthenticatedUserId(req);
      if (!userId) {
        return jsonError(401, 'UNAUTHORIZED', 'Authentication is required to redeem an invite.');
      }

      const body = (await req.json()) as { invite_code?: string; code?: string };
      const code = (body.invite_code ?? body.code)?.trim().toUpperCase();
      if (!code) {
        return jsonError(400, 'VALIDATION_ERROR', 'invite_code is required.');
      }

      const { data: invite, error } = await adminClient
        .from('workspace_invites')
        .select(INVITE_COLUMNS)
        .eq('invite_code', code)
        .maybeSingle<InviteRow>();

      if (error) {
        return jsonError(500, 'INTERNAL_ERROR', error.message, true);
      }

      const invalidReason = validateInviteActive(invite, Date.now());
      if (invalidReason || !invite) {
        return jsonError(404, 'INVITE_EXPIRED', invalidReason ?? 'Invite unavailable.');
      }

      if (await isWorkspaceDeleted(adminClient, invite.workspace_id)) {
        return jsonError(404, 'INVITE_EXPIRED', 'This workspace is no longer available.');
      }

      // Reject an existing member before consuming an invite use.
      const { data: existingMember } = await adminClient
        .from('workspace_members')
        .select('id')
        .eq('workspace_id', invite.workspace_id)
        .eq('user_id', userId)
        .is('deleted_at', null)
        .maybeSingle<{ id: string }>();

      if (existingMember) {
        return jsonError(409, 'ALREADY_MEMBER', 'You already belong to this workspace.');
      }

      // Atomically claim one invite slot guarded by used_count < max_uses.
      const { data: claimed, error: claimError } = await adminClient
        .from('workspace_invites')
        .update({ used_count: invite.used_count + 1 })
        .eq('id', invite.id)
        .eq('used_count', invite.used_count)
        .is('revoked_at', null)
        .select('id')
        .maybeSingle();

      if (claimError || !claimed) {
        return jsonError(409, 'INVITE_EXPIRED', 'Invite was already claimed or expired.', true);
      }

      const nowIso = new Date().toISOString();
      const { error: memberError } = await adminClient.from('workspace_members').upsert(
        {
          id: crypto.randomUUID(),
          workspace_id: invite.workspace_id,
          user_id: userId,
          role: 'member',
          joined_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        },
        { onConflict: 'workspace_id,user_id' },
      );

      if (memberError) {
        // Release the claimed use only if this request's increment is still there.
        await adminClient
          .from('workspace_invites')
          .update({ used_count: invite.used_count })
          .eq('id', invite.id)
          .eq('used_count', invite.used_count + 1);
        return jsonError(500, 'INTERNAL_ERROR', memberError.message, true);
      }

      return jsonOk({
        workspace_id: invite.workspace_id,
        role: 'member',
      });
    }

    return jsonError(405, 'VALIDATION_ERROR', 'Method not allowed.');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return jsonError(500, 'INTERNAL_ERROR', message);
  }
});
