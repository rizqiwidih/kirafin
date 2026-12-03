import { handleCorsPreflight } from '../_shared/cors.ts';
import { decryptApiKey, encryptApiKey } from '../_shared/crypto.ts';
import { jsonError, jsonOk } from '../_shared/errors.ts';
import { assertSafeUpstreamBaseUrl } from '../_shared/ssrf.ts';
import { createServiceClient, getAuthenticatedUserId } from '../_shared/supabaseAdmin.ts';

type Locale = 'id' | 'en';
type TonePersona = 'silly' | 'professional' | 'formal_brief' | 'casual_friendly' | 'toxic';
type AiTaskType = 'chat' | 'parse_text' | 'parse_receipt' | 'monthly_review';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_CALLS = 30;
const workspaceCallTimestamps = new Map<string, number[]>();

function isRateLimited(workspaceId: string): boolean {
  const now = Date.now();
  const recent = (workspaceCallTimestamps.get(workspaceId) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS,
  );
  if (recent.length >= RATE_LIMIT_MAX_CALLS) {
    workspaceCallTimestamps.set(workspaceId, recent);
    return true;
  }
  recent.push(now);
  workspaceCallTimestamps.set(workspaceId, recent);
  return false;
}

function redactPiiText(rawText: string): string {
  return rawText
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED]')
    .replace(/(?:\+62|62|0)8[1-9][0-9-]{7,12}/g, '[REDACTED]')
    .replace(/\b\d[\d -]{8,18}\d\b/g, '[REDACTED]');
}

function stripMarkdownFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = /^```(?:json|kirafin_draft)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced?.[1] ? fenced[1].trim() : trimmed;
}

function buildToneInstruction(locale: Locale, tone: TonePersona): string {
  const table: Record<TonePersona, Record<Locale, string>> = {
    silly: {
      en: 'Playful, goofy humor with quirky money analogies while keeping every number accurate.',
      id: 'Gaya kocak dan menghibur dengan analogi lucu soal uang, tetap menjaga akurasi angka.',
    },
    professional: {
      en: 'Calm, structured, objective financial advisor voice with concrete next steps.',
      id: 'Gaya penasihat keuangan yang tenang, rapi, objektif, dan langsung ke langkah praktis.',
    },
    formal_brief: {
      en: 'Ultra-concise formal register. Maximum 3 short sentences. Zero small talk.',
      id: 'Bahasa baku, sangat ringkas, langsung pada inti angka dan tindakan tanpa basa-basi.',
    },
    casual_friendly: {
      en: 'Warm, supportive friend tone using natural everyday language.',
      id: 'Gaya teman dekat yang ramah, santai, dan suportif sehari-hari.',
    },
    toxic: {
      en: 'Blunt, sarcastic financial roaster targeting ONLY spending habits and budgets. Zero hate speech or slurs.',
      id: 'Gaya roasting finansial yang blak-blakan dan sarkas menyindir HANYA kebiasaan belanja boros. Dilarang keras memakai konten SARA atau ujaran kebencian.',
    },
  };
  return table[tone][locale];
}

function sanitizeSnapshot(
  raw: Record<string, unknown>,
  privacyMode: boolean,
  allowedChildWalletIds: Set<string> | null,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const blockedKeys = new Set([
    'account_number',
    'account_numbers',
    'raw_notes',
    'notes',
    'merchant_addresses',
    'debt_person_names',
  ]);

  for (const [key, value] of Object.entries(raw)) {
    if (privacyMode && blockedKeys.has(key)) {
      continue;
    }
    if (key === 'wallets' && allowedChildWalletIds && Array.isArray(value)) {
      out.wallets = value.filter((item) => {
        if (!item || typeof item !== 'object') return false;
        const id = (item as { id?: unknown }).id;
        return typeof id === 'string' && allowedChildWalletIds.has(id);
      });
      continue;
    }
    out[key] = typeof value === 'string' && privacyMode ? redactPiiText(value) : value;
  }
  return out;
}

interface ChatCompletionPayload {
  choices?: Array<{ message?: { content?: string | null } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

async function callUpstreamChatCompletions(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: unknown[];
}): Promise<
  { ok: true; data: ChatCompletionPayload } | { ok: false; status: number; msg: string }
> {
  const res = await fetch(`${params.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: params.model,
      temperature: 0.2,
      messages: params.messages,
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return { ok: false, status: res.status, msg: errText.slice(0, 240) };
  }

  const data = (await res.json()) as ChatCompletionPayload;
  return { ok: true, data };
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const url = new URL(req.url);
  const isConfigRoute = url.pathname.endsWith('/config');
  const service = createServiceClient();

  const userId = await getAuthenticatedUserId(req);
  if (!userId) {
    return jsonError(401, 'UNAUTHORIZED', 'Authentication token missing or invalid.');
  }

  if (isConfigRoute && req.method === 'DELETE') {
    const workspaceId = url.searchParams.get('workspace_id')?.trim();
    if (!workspaceId) {
      return jsonError(400, 'VALIDATION_ERROR', 'workspace_id query param required.');
    }
    const { data: member } = await service
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', workspaceId)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .maybeSingle();

    if (member?.role !== 'admin') {
      return jsonError(403, 'FORBIDDEN_ROLE', 'Only workspace admins can delete AI config.');
    }

    await service.from('workspace_ai_configs').delete().eq('workspace_id', workspaceId);
    return jsonOk({ deleted: true });
  }

  if (isConfigRoute && req.method === 'POST') {
    let cfgBody: {
      workspace_id?: string;
      base_url?: string;
      api_key?: string;
      model_id?: string;
      privacy_mode?: boolean;
      is_enabled?: boolean;
    };
    try {
      cfgBody = await req.json();
    } catch {
      return jsonError(400, 'VALIDATION_ERROR', 'Invalid JSON body.');
    }

    const workspaceId = cfgBody.workspace_id?.trim();
    const baseUrlRaw = cfgBody.base_url?.trim();
    const modelId = cfgBody.model_id?.trim();
    if (!workspaceId || !baseUrlRaw || !modelId) {
      return jsonError(
        400,
        'VALIDATION_ERROR',
        'workspace_id, base_url, and model_id are required.',
      );
    }

    const { data: member } = await service
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', workspaceId)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .maybeSingle();

    if (member?.role !== 'admin') {
      return jsonError(403, 'FORBIDDEN_ROLE', 'Only workspace admins can save AI configuration.');
    }

    let normalizedBaseUrl: string;
    try {
      normalizedBaseUrl = await assertSafeUpstreamBaseUrl(baseUrlRaw);
    } catch (err) {
      return jsonError(
        400,
        'SSRF_BLOCKED',
        err instanceof Error ? err.message : 'Base URL blocked by SSRF check.',
      );
    }

    const secret = Deno.env.get('AI_KEY_ENCRYPTION_SECRET');
    if (!secret) {
      return jsonError(500, 'INTERNAL_ERROR', 'AI_KEY_ENCRYPTION_SECRET is missing.');
    }

    const { data: existing } = await service
      .from('workspace_ai_configs')
      .select('encrypted_api_key, encryption_iv, encryption_tag, api_key_last4')
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    const newKey = cfgBody.api_key?.trim();
    if (!newKey && !existing) {
      return jsonError(400, 'VALIDATION_ERROR', 'api_key is required on initial AI setup.');
    }

    const encryptedFields = newKey
      ? await encryptApiKey(newKey, secret)
      : {
          encrypted_api_key: String(existing?.encrypted_api_key),
          encryption_iv: String(existing?.encryption_iv),
          encryption_tag: String(existing?.encryption_tag),
          api_key_last4: String(existing?.api_key_last4),
        };

    const nowIso = new Date().toISOString();
    const { error: upsertErr } = await service.from('workspace_ai_configs').upsert({
      workspace_id: workspaceId,
      base_url: normalizedBaseUrl,
      ...encryptedFields,
      model_id: modelId,
      privacy_mode: cfgBody.privacy_mode ?? true,
      is_enabled: cfgBody.is_enabled ?? true,
      updated_by: userId,
      updated_at: nowIso,
    });

    if (upsertErr) {
      return jsonError(500, 'INTERNAL_ERROR', upsertErr.message);
    }

    return jsonOk({
      workspace_id: workspaceId,
      base_url: normalizedBaseUrl,
      api_key_last4: encryptedFields.api_key_last4,
      model_id: modelId,
      privacy_mode: cfgBody.privacy_mode ?? true,
      is_enabled: cfgBody.is_enabled ?? true,
      updated_at: nowIso,
    });
  }

  if (req.method !== 'POST') {
    return jsonError(405, 'VALIDATION_ERROR', 'Method not allowed.');
  }

  let body: {
    workspace_id?: string;
    task?: AiTaskType;
    locale?: Locale;
    tone?: TonePersona;
    privacy_mode_override?: boolean | null;
    messages?: Array<{ role: string; content: string }>;
    context_snapshot?: Record<string, unknown>;
    receipt_payload?: { ocr_text?: string | null; image_base64?: string | null };
  };
  try {
    body = await req.json();
  } catch {
    return jsonError(400, 'VALIDATION_ERROR', 'Invalid JSON body.');
  }

  const workspaceId = body.workspace_id?.trim();
  const task = body.task;
  if (!workspaceId || !task) {
    return jsonError(400, 'VALIDATION_ERROR', 'workspace_id and task are required.');
  }

  if (isRateLimited(workspaceId)) {
    return jsonError(429, 'RATE_LIMITED', 'AI rate limit exceeded (30 requests/min).', true);
  }

  const { data: member } = await service
    .from('workspace_members')
    .select('role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!member) {
    return jsonError(403, 'FORBIDDEN_ROLE', 'Not an active member of this workspace.');
  }

  let allowedChildWallets: Set<string> | null = null;
  if (member.role === 'child') {
    const { data: assignments } = await service
      .from('child_wallet_assignments')
      .select('wallet_id')
      .eq('workspace_id', workspaceId)
      .eq('user_id', userId);
    allowedChildWallets = new Set((assignments ?? []).map((a) => String(a.wallet_id)));
  }

  const { data: config } = await service
    .from('workspace_ai_configs')
    .select('*')
    .eq('workspace_id', workspaceId)
    .maybeSingle();

  if (!config?.is_enabled) {
    return jsonError(404, 'AI_MODEL_NOT_FOUND', 'Workspace AI provider is not enabled.');
  }

  const encryptionSecret = Deno.env.get('AI_KEY_ENCRYPTION_SECRET');
  if (!encryptionSecret) {
    return jsonError(500, 'INTERNAL_ERROR', 'AI_KEY_ENCRYPTION_SECRET missing.');
  }

  let safeBaseUrl: string;
  try {
    safeBaseUrl = await assertSafeUpstreamBaseUrl(String(config.base_url));
  } catch (err) {
    return jsonError(
      400,
      'SSRF_BLOCKED',
      err instanceof Error ? err.message : 'Configured base_url blocked.',
    );
  }

  const apiKey = await decryptApiKey(
    {
      encrypted_api_key: String(config.encrypted_api_key),
      encryption_iv: String(config.encryption_iv),
      encryption_tag: String(config.encryption_tag),
    },
    encryptionSecret,
  );

  const locale: Locale = body.locale === 'id' ? 'id' : 'en';
  const tone: TonePersona = body.tone ?? 'casual_friendly';
  const effectivePrivacy = Boolean(config.privacy_mode) || body.privacy_mode_override === true;

  const sanitizedSnapshot = sanitizeSnapshot(
    body.context_snapshot ?? {},
    effectivePrivacy,
    allowedChildWallets,
  );

  const ocrTextRaw = body.receipt_payload?.ocr_text ?? '';
  const sanitizedOcrText = effectivePrivacy ? redactPiiText(ocrTextRaw) : ocrTextRaw;
  const imageBase64 = effectivePrivacy ? null : (body.receipt_payload?.image_base64 ?? null);

  const systemPrompt = [
    'You are Kira, financial assistant inside Kirafin.',
    `Language: ${locale}. Tone: ${buildToneInstruction(locale, tone)}`,
    `Task: ${task}. Use ONLY values in <snapshot>. Never invent numbers or use em dashes.`,
    task === 'parse_text' || task === 'parse_receipt'
      ? 'Return ONLY raw valid JSON matching the requested Kirafin schema.'
      : 'If proposing a ledger entry inside chat, include a ```kirafin_draft JSON block.',
    `<snapshot>${JSON.stringify(sanitizedSnapshot)}</snapshot>`,
  ].join('\n');

  let usedFallbackOcr = false;
  let messagesToSend: unknown[];

  if (task === 'parse_receipt' && imageBase64) {
    messagesToSend = [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Parse this receipt or transfer proof into JSON.' },
          { type: 'image_url', image_url: { url: imageBase64 } },
        ],
      },
    ];
  } else if (task === 'parse_receipt') {
    messagesToSend = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Receipt OCR text:\n${sanitizedOcrText}` },
    ];
  } else {
    messagesToSend = [{ role: 'system', content: systemPrompt }, ...(body.messages ?? [])];
  }

  let upstream = await callUpstreamChatCompletions({
    baseUrl: safeBaseUrl,
    apiKey,
    model: String(config.model_id),
    messages: messagesToSend,
  });

  // Automatic Vision-to-OCR fallback if selected model rejects multimodal image payloads.
  if (
    !upstream.ok &&
    task === 'parse_receipt' &&
    imageBase64 &&
    [400, 404, 415, 422].includes(upstream.status) &&
    sanitizedOcrText.trim().length > 0
  ) {
    usedFallbackOcr = true;
    upstream = await callUpstreamChatCompletions({
      baseUrl: safeBaseUrl,
      apiKey,
      model: String(config.model_id),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Receipt OCR text:\n${sanitizedOcrText}` },
      ],
    });
  }

  if (!upstream.ok) {
    if (upstream.status === 401 || upstream.status === 403) {
      return jsonError(401, 'AI_UPSTREAM_UNAUTHORIZED', 'AI provider rejected API key.');
    }
    return jsonError(
      502,
      'INTERNAL_ERROR',
      `AI upstream error (${upstream.status}): ${upstream.msg}`,
      true,
    );
  }

  let content = upstream.data.choices?.[0]?.message?.content?.trim() ?? '';

  if (task === 'parse_text' || task === 'parse_receipt') {
    const parseJsonAttempt = (raw: string) => {
      try {
        return JSON.parse(stripMarkdownFences(raw)) as Record<string, unknown>;
      } catch {
        return null;
      }
    };

    let parsedObj = parseJsonAttempt(content);
    if (!parsedObj) {
      // Single repair retry before failing over cleanly on client.
      const repairRes = await callUpstreamChatCompletions({
        baseUrl: safeBaseUrl,
        apiKey,
        model: String(config.model_id),
        messages: [
          ...messagesToSend,
          { role: 'assistant', content },
          {
            role: 'user',
            content:
              'Your response was not valid JSON. Return ONLY valid raw JSON with no markdown.',
          },
        ],
      });
      if (repairRes.ok) {
        content = repairRes.data.choices?.[0]?.message?.content?.trim() ?? '';
        parsedObj = parseJsonAttempt(content);
      }
    }

    if (!parsedObj) {
      return jsonError(422, 'VALIDATION_ERROR', 'Model returned malformed structured JSON.');
    }

    const drafts = Array.isArray(parsedObj.drafts) ? parsedObj.drafts : [parsedObj];
    return jsonOk({
      task,
      used_fallback_ocr: usedFallbackOcr,
      model: String(config.model_id),
      reply: null,
      drafts,
      usage: upstream.data.usage ?? null,
    });
  }

  return jsonOk({
    task,
    used_fallback_ocr: usedFallbackOcr,
    model: String(config.model_id),
    reply: content,
    drafts: [],
    usage: upstream.data.usage ?? null,
  });
});
