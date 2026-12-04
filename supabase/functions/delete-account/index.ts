import { handleCorsPreflight } from '../_shared/cors.ts';
import { jsonError, jsonOk } from '../_shared/errors.ts';
import { createServiceClient, getAuthenticatedUserId } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    if (req.method !== 'POST') {
      return jsonError(405, 'VALIDATION_ERROR', 'Method not allowed.');
    }

    const userId = await getAuthenticatedUserId(req);
    if (!userId) {
      return jsonError(401, 'UNAUTHORIZED', 'Authentication is required to delete an account.');
    }

    const adminClient = createServiceClient();
    const { error } = await adminClient.rpc('delete_account', { p_user_id: userId });
    if (error) {
      return jsonError(500, 'INTERNAL_ERROR', error.message, true);
    }

    return jsonOk({ deleted: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return jsonError(500, 'INTERNAL_ERROR', message);
  }
});
