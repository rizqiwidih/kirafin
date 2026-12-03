import {
  type AiTaskType,
  type Locale,
  redactContextSnapshot,
  sanitizeReceiptPayloadForAi,
  type TonePersona,
} from '@kirafin/core';
import { getMobileSupabase } from './supabase';

export interface PublicWorkspaceAiConfig {
  readonly workspace_id: string;
  readonly base_url: string;
  readonly api_key_last4: string;
  readonly model_id: string;
  readonly privacy_mode: boolean;
  readonly is_enabled: boolean;
  readonly updated_at: string;
}

export interface DiscoveredAiModel {
  readonly id: string;
  readonly owned_by: string | null;
}

async function getAuthHeaders(): Promise<{ url: string; anonKey: string; token: string }> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const client = getMobileSupabase();
  if (!client || !url || !anonKey || url.includes('your-project-ref')) {
    throw new Error('Supabase configuration is missing. Configure cloud URL and anon key first.');
  }
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('Sign in to your cloud account to use Kira AI.');
  }
  return {
    url,
    anonKey,
    token,
  };
}

export async function fetchWorkspaceAiConfigPublic(
  workspaceId: string,
): Promise<PublicWorkspaceAiConfig | null> {
  const client = getMobileSupabase();
  if (!client) return null;
  const { data, error } = await client
    .from('workspace_ai_config_public')
    .select('*')
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  if (error || !data) return null;
  return data as PublicWorkspaceAiConfig;
}

export async function saveWorkspaceAiConfig(params: {
  workspaceId: string;
  baseUrl: string;
  apiKey?: string | undefined;
  modelId: string;
  privacyMode: boolean;
  isEnabled: boolean;
}): Promise<PublicWorkspaceAiConfig> {
  const { url, anonKey, token } = await getAuthHeaders();
  const res = await fetch(`${url}/functions/v1/ai-proxy/config`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      workspace_id: params.workspaceId,
      base_url: params.baseUrl.trim(),
      api_key: params.apiKey?.trim() || undefined,
      model_id: params.modelId.trim(),
      privacy_mode: params.privacyMode,
      is_enabled: params.isEnabled,
    }),
  });
  const json = (await res.json()) as PublicWorkspaceAiConfig & {
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(json.error?.message ?? 'Failed to save AI configuration.');
  }
  return json;
}

export async function deleteWorkspaceAiConfig(workspaceId: string): Promise<void> {
  const { url, anonKey, token } = await getAuthHeaders();
  const res = await fetch(
    `${url}/functions/v1/ai-proxy/config?workspace_id=${encodeURIComponent(workspaceId)}`,
    {
      method: 'DELETE',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
    },
  );
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(json.error?.message ?? 'Failed to delete AI configuration.');
  }
}

export async function fetchAiProviderModels(params: {
  workspaceId: string;
  baseUrl?: string | undefined;
  apiKey?: string | undefined;
}): Promise<{ models: DiscoveredAiModel[]; providerSupportsModelsEndpoint: boolean }> {
  const { url, anonKey, token } = await getAuthHeaders();
  const res = await fetch(`${url}/functions/v1/ai-models`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      workspace_id: params.workspaceId,
      base_url: params.baseUrl?.trim() || undefined,
      api_key: params.apiKey?.trim() || undefined,
    }),
  });
  const json = (await res.json()) as {
    models?: DiscoveredAiModel[];
    provider_supports_models_endpoint?: boolean;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(json.error?.message ?? 'Could not fetch models from provider.');
  }
  return {
    models: json.models ?? [],
    providerSupportsModelsEndpoint: Boolean(json.provider_supports_models_endpoint),
  };
}

export async function invokeKiraAiProxy(params: {
  workspaceId: string;
  task: AiTaskType;
  locale: Locale;
  tone: TonePersona;
  privacyMode: boolean;
  messages: ReadonlyArray<{ role: 'user' | 'assistant'; content: string }>;
  contextSnapshot: Record<string, unknown>;
  receiptPayload?: { ocr_text?: string | null; image_base64?: string | null };
}): Promise<{
  model: string;
  reply: string | null;
  drafts: Record<string, unknown>[];
  usedFallbackOcr: boolean;
}> {
  const { url, anonKey, token } = await getAuthHeaders();
  const sanitizedSnapshot = redactContextSnapshot(params.contextSnapshot, params.privacyMode);
  const sanitizedReceipt = params.receiptPayload
    ? sanitizeReceiptPayloadForAi(params.receiptPayload, params.privacyMode)
    : undefined;

  const res = await fetch(`${url}/functions/v1/ai-proxy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      workspace_id: params.workspaceId,
      task: params.task,
      locale: params.locale,
      tone: params.tone,
      privacy_mode_override: params.privacyMode,
      messages: params.messages,
      context_snapshot: sanitizedSnapshot,
      receipt_payload: sanitizedReceipt,
    }),
  });
  const json = (await res.json()) as {
    model?: string;
    reply?: string | null;
    drafts?: Record<string, unknown>[];
    used_fallback_ocr?: boolean;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(json.error?.message ?? 'Kira request failed.');
  }
  return {
    model: json.model ?? 'custom',
    reply: json.reply ?? null,
    drafts: json.drafts ?? [],
    usedFallbackOcr: Boolean(json.used_fallback_ocr),
  };
}
