import { z } from 'zod';
import { LocaleSchema, TonePersonaSchema } from '../types/domain';

export const AiTaskTypeSchema = z.enum(['chat', 'parse_text', 'parse_receipt', 'monthly_review']);
export type AiTaskType = z.infer<typeof AiTaskTypeSchema>;

export const AiReceiptSplitItemSchema = z.object({
  category: z.string().trim().min(1),
  amount_minor: z.number().int().positive(),
  note: z.string().trim().default(''),
});

export const AiSplitBillSchema = z.object({
  total_people: z.number().int().min(2),
  user_share_minor: z.number().int().nonnegative(),
  participants: z.array(
    z.object({
      name: z.string().trim().min(1),
      share_minor: z.number().int().positive(),
    }),
  ),
});

export const AiDraftTransactionSchema = z.object({
  type: z.enum(['expense', 'income', 'transfer']),
  amount_minor: z.number().int().positive(),
  fee_minor: z.number().int().nonnegative().default(0),
  currency_code: z.string().trim().min(3).max(5).default('IDR'),
  wallet_name: z.string().trim().nullable().optional().default(null),
  counterparty_wallet_name: z.string().trim().nullable().optional().default(null),
  category_name: z.string().trim().nullable().optional().default(null),
  suggested_category: z.string().trim().nullable().optional().default(null),
  merchant_name: z.string().trim().nullable().optional().default(null),
  note: z.string().trim().nullable().optional().default(null),
  occurred_at: z.string().trim().nullable().optional().default(null),
  splits: z.array(AiReceiptSplitItemSchema).optional().default([]),
  split_bill: AiSplitBillSchema.nullable().optional().default(null),
  confidence: z.number().min(0).max(1).default(0.8),
});
export type AiDraftTransaction = z.infer<typeof AiDraftTransactionSchema>;

export const AiParseTextOutputSchema = z.object({
  drafts: z.array(AiDraftTransactionSchema).min(1),
});

export const AiProxyChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string().trim().min(1).max(16_000),
});

export const AiProxyRequestSchema = z.object({
  workspace_id: z.string().uuid(),
  task: AiTaskTypeSchema,
  locale: LocaleSchema.default('en'),
  tone: TonePersonaSchema.default('casual_friendly'),
  privacy_mode_override: z.boolean().nullable().optional().default(null),
  messages: z.array(AiProxyChatMessageSchema).default([]),
  context_snapshot: z.record(z.string(), z.unknown()).default({}),
  receipt_payload: z
    .object({
      ocr_text: z.string().max(128_000).nullable().optional().default(null),
      image_base64: z.string().max(5_500_000).nullable().optional().default(null),
    })
    .optional(),
});

// Strips accidental markdown code fences so custom models that ignore JSON-only rules still parse.
export function stripMarkdownJsonFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = /^```(?:json|kirafin_draft)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  const embeddedMatch = /```(?:json|kirafin_draft)?\s*([\s\S]*?)\s*```/i.exec(trimmed);
  if (embeddedMatch?.[1]) {
    return embeddedMatch[1].trim();
  }
  return trimmed;
}

export function extractChatDraftBlock(replyText: string): AiDraftTransaction | null {
  const match = /```kirafin_draft\s*([\s\S]*?)\s*```/i.exec(replyText);
  if (!match?.[1]) {
    return null;
  }
  try {
    const parsedJson = JSON.parse(match[1].trim()) as unknown;
    const validated = AiDraftTransactionSchema.safeParse(parsedJson);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

export function validateAiStructuredDrafts(
  task: 'parse_text' | 'parse_receipt',
  rawOutput: string,
): { ok: true; drafts: AiDraftTransaction[] } | { ok: false; errorSummary: string } {
  const cleaned = stripMarkdownJsonFences(rawOutput);
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch (err) {
    return {
      ok: false,
      errorSummary: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON output.',
    };
  }

  if (task === 'parse_text') {
    const res = AiParseTextOutputSchema.safeParse(parsedJson);
    if (!res.success) {
      return { ok: false, errorSummary: res.error.message };
    }
    return { ok: true, drafts: res.data.drafts };
  }

  const receiptRes = AiDraftTransactionSchema.safeParse(parsedJson);
  if (!receiptRes.success) {
    return { ok: false, errorSummary: receiptRes.error.message };
  }
  return { ok: true, drafts: [receiptRes.data] };
}
