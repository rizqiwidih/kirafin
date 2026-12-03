import { describe, expect, it } from 'vitest';
import {
  buildChatSystemPrompt,
  extractChatDraftBlock,
  redactContextSnapshot,
  redactPiiText,
  sanitizeReceiptPayloadForAi,
  stripMarkdownJsonFences,
  validateAiStructuredDrafts,
} from '../src';

describe('@kirafin/core AI redaction, prompts, and structured draft validation', () => {
  it('redacts emails, Indonesian phone numbers, 10+ digit accounts, raw notes, and image_base64 when privacy mode is active', () => {
    const rawOcr = 'Transfer BCA 1234567890 ke user@example.com hub +6281234567890 total 45.000';
    const redactedText = redactPiiText(rawOcr);
    expect(redactedText).not.toContain('1234567890');
    expect(redactedText).not.toContain('user@example.com');
    expect(redactedText).not.toContain('081234567890');
    expect(redactedText).toContain('[REDACTED]');

    const sanitizedPayload = sanitizeReceiptPayloadForAi(
      {
        ocr_text: rawOcr,
        image_base64: 'data:image/jpeg;base64,/9j/4AAQ...',
      },
      true,
    );
    expect(sanitizedPayload.image_base64).toBeNull();
    expect(sanitizedPayload.ocr_text).not.toContain('user@example.com');

    const snapshot = redactContextSnapshot(
      {
        currency: 'IDR',
        safe_to_spend_daily_minor: 85_000,
        account_numbers: ['1234567890'],
        raw_notes: 'Transfer private debt',
      },
      true,
    );
    expect(snapshot.currency).toBe('IDR');
    expect(snapshot.account_numbers).toBeUndefined();
    expect(snapshot.raw_notes).toBeUndefined();
  });

  it('strips markdown fences and validates parse_text and parse_receipt JSON via Zod', () => {
    const wrappedJson = [
      '```json',
      JSON.stringify({
        type: 'expense',
        amount_minor: 47_500,
        fee_minor: 2_500,
        currency_code: 'IDR',
        merchant_name: 'Indomaret',
        splits: [
          { category: 'Groceries', amount_minor: 32_500, note: 'Milk' },
          { category: 'Snacks', amount_minor: 15_000, note: 'Coffee' },
        ],
        confidence: 0.92,
      }),
      '```',
    ].join('\n');

    expect(stripMarkdownJsonFences(wrappedJson).startsWith('{')).toBe(true);
    const receiptRes = validateAiStructuredDrafts('parse_receipt', wrappedJson);
    expect(receiptRes.ok).toBe(true);
    if (receiptRes.ok) {
      expect(receiptRes.drafts[0]?.amount_minor).toBe(47_500);
      expect(receiptRes.drafts[0]?.splits).toHaveLength(2);
    }

    const malformed = validateAiStructuredDrafts('parse_text', '{"drafts":[{"amount_minor":-10}]}');
    expect(malformed.ok).toBe(false);
  });

  it('builds chat system prompt with snapshot and parses embedded kirafin_draft block', () => {
    const prompt = buildChatSystemPrompt({
      locale: 'id',
      tone: 'toxic',
      currencyCode: 'IDR',
      sanitizedContext: { safe_to_spend_daily_minor: 75_000 },
    });
    expect(prompt).toContain('Active language: id');
    expect(prompt).toContain('75000');

    const reply =
      'Catat dulu nih.\n```kirafin_draft\n{"type":"expense","amount_minor":28000,"currency_code":"IDR","merchant_name":"Kopi"}\n```';
    const draft = extractChatDraftBlock(reply);
    expect(draft?.amount_minor).toBe(28_000);
    expect(draft?.merchant_name).toBe('Kopi');
  });
});
