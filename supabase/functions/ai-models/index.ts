import { handleCorsPreflight } from '../_shared/cors.ts';
import { decryptApiKey } from '../_shared/crypto.ts';
import { jsonError, jsonOk } from '../_shared/errors.ts';
import { assertSafeUpstreamBaseUrl } from '../_shared/ssrf.ts';
import { createServiceClient, getAuthenticatedUserId } from '../_shared/supabaseAdmin.ts';

interface ModelsRequestBody {
  workspace_id?: string;
  base_url?: string;
  api_key?: string;
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonError(405, 'VALIDATION_ERROR', 'Method not allowed.');
  }

  const userId = await getAuthenticatedUserId(req);
  if (!userId) {
    return jsonError(401, 'UNAUTHORIZED', 'Valid session token required.');
  }

  let body: ModelsRequestBody;
  try {
    body = (await req.json()) as ModelsRequestBody;
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid JSON body.');
  }

  const workspaceId = body.workspace_id?.trim();
  if (!workspaceId) {
    return jsonError(400, 'VALIDATION_ERROR', 'workspace_id is required.');
  }

  const service = createServiceClient();
  const { data: membership } = await service
    .from('workspace_members')
    .select('role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();

  if (membership?.role !== 'admin') {
    return jsonError(403, 'FORBIDDEN_ROLE', 'Only workspace admins can query AI models.');
  }

  let baseUrlInput = body.base_url?.trim() ?? '';
  let plainKey = body.api_key?.trim() ?? '';

  if (!baseUrlInput || !plainKey) {
    const { data: stored } = await service
      .from('workspace_ai_configs')
      .select('base_url, encrypted_api_key, encryption_iv, encryption_tag')
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (!stored) {
      return jsonError(
        400,
        'VALIDATION_ERROR',
        'Provide base_url and api_key or save config first.',
      );
    }
    baseUrlInput = baseUrlInput || String(stored.base_url);
    if (!plainKey) {
      const secret = Deno.env.get('AI_KEY_ENCRYPTION_SECRET');
      if (!secret) {
        return jsonError(500, 'INTERNAL_ERROR', 'AI_KEY_ENCRYPTION_SECRET is not configured.');
      }
      plainKey = await decryptApiKey(
        {
          encrypted_api_key: String(stored.encrypted_api_key),
          encryption_iv: String(stored.encryption_iv),
          encryption_tag: String(stored.encryption_tag),
        },
        secret,
      );
    }
  }

  let normalizedBaseUrl: string;
  try {
    normalizedBaseUrl = await assertSafeUpstreamBaseUrl(baseUrlInput);
  } catch (err) {
    return jsonError(
      400,
      'SSRF_BLOCKED',
      err instanceof Error ? err.message : 'Base URL failed SSRF validation.',
    );
  }

  try {
    const upstreamRes = await fetch(`${normalizedBaseUrl}/models`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${plainKey}`,
        Accept: 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });

    if (upstreamRes.status === 404 || upstreamRes.status === 405) {
      return jsonOk({
        models: [],
        provider_supports_models_endpoint: false,
      });
    }

    if (upstreamRes.status === 401 || upstreamRes.status === 403) {
      return jsonError(401, 'AI_UPSTREAM_UNAUTHORIZED', 'Provider rejected the API key.');
    }

    if (!upstreamRes.ok) {
      return jsonError(
        502,
        'INTERNAL_ERROR',
        `Provider returned HTTP ${upstreamRes.status} from /models.`,
        true,
      );
    }

    const rawJson = (await upstreamRes.json()) as
      | { data?: Array<{ id?: string; owned_by?: string }> }
      | Array<{ id?: string; owned_by?: string }>;

    const rawList = Array.isArray(rawJson) ? rawJson : (rawJson.data ?? []);
    const models = rawList
      .filter((item): item is { id: string; owned_by?: string } => typeof item.id === 'string')
      .map((item) => ({
        id: item.id,
        owned_by: item.owned_by ?? null,
      }));

    return jsonOk({
      models,
      provider_supports_models_endpoint: true,
    });
  } catch (err) {
    return jsonError(
      502,
      'INTERNAL_ERROR',
      err instanceof Error ? err.message : 'Failed to reach upstream /models endpoint.',
      true,
    );
  }
});
