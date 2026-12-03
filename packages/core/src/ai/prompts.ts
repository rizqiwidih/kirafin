import type { Locale, TonePersona } from '../types/domain';

export interface AiProviderPreset {
  readonly id: string;
  readonly label: string;
  readonly baseUrl: string;
  readonly suggestedModel: string;
}

export const WORKSPACE_AI_PROVIDER_PRESETS: readonly AiProviderPreset[] = [
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    suggestedModel: 'google/gemini-2.5-flash',
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    suggestedModel: 'llama-3.3-70b-versatile',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    suggestedModel: 'gpt-4.1-mini',
  },
  {
    id: 'gemini',
    label: 'Gemini (OpenAI-Compat)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    suggestedModel: 'gemini-2.5-flash',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    suggestedModel: 'deepseek-chat',
  },
  {
    id: 'together',
    label: 'Together AI',
    baseUrl: 'https://api.together.xyz/v1',
    suggestedModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
  },
];

export const TONE_DIRECTIVES: Record<TonePersona, Record<Locale, string>> = {
  silly: {
    en: 'Playful, goofy, lighthearted humor using quirky money metaphors and unexpected jokes while keeping all numbers accurate.',
    id: 'Gaya bicara kocak, receh, dan menghibur dengan analogi lucu soal uang, tetap menjaga akurasi semua angka.',
  },
  professional: {
    en: 'Calm, structured, objective financial advisor voice. Clear bullet points, concrete numbers, actionable steps.',
    id: 'Gaya penasihat keuangan yang tenang, rapi, objektif, jelas, dan langsung ke langkah praktis berbasis angka.',
  },
  formal_brief: {
    en: 'Ultra-concise formal register. Maximum 3 short sentences or compact rows. Zero small talk.',
    id: 'Bahasa baku, sangat ringkas, langsung pada inti angka dan tindakan. Tanpa basa-basi.',
  },
  casual_friendly: {
    en: 'Warm, supportive friend voice using everyday conversational phrasing without sounding robotic.',
    id: 'Gaya teman dekat yang ramah, santai, suportif, pakai bahasa sehari-hari yang natural.',
  },
  toxic: {
    en: 'Brutally blunt, sharp, sarcastic financial roaster. Call out impulse spending, delivery fees, and broken budgets relentlessly with spicy banter and sharp slang. Target ONLY financial habits and choices; never use hate speech, slurs, or ethnic/religious/racial attacks.',
    id: 'Gaya roasting finansial yang blak-blakan, pedas, sarkas, dan menohok pakai bahasa gaul tajam untuk menyindir kebiasaan boros, jajan impulsif, dan budget jebol. Sasaran roasting HANYA kebiasaan belanja dan keuangan; dilarang keras memakai konten SARA, ujaran kebencian, atau penghinaan identitas.',
  },
};

export function buildChatSystemPrompt(params: {
  locale: Locale;
  tone: TonePersona;
  currencyCode: string;
  sanitizedContext: Record<string, unknown>;
}): string {
  return [
    'You are Kira, the financial assistant inside Kirafin.',
    `Active language: ${params.locale} (respond strictly in this language).`,
    `Tone style: ${TONE_DIRECTIVES[params.tone][params.locale]}`,
    '',
    'Rules:',
    '- Base every number strictly on the JSON inside <workspace_snapshot>. Never fabricate balances, categories, or dates.',
    `- Format currency using ${params.currencyCode} conventions (e.g. Rp45.000 for IDR, $12.50 for USD).`,
    '- Keep answers concise (under 180 words unless asked for a table) and never use em dashes.',
    '- If the user asks to log a transaction inside chat, include a JSON block fenced with ```kirafin_draft matching DraftTransaction schema so the app renders a Confirm button.',
    '- If asked about data missing from <workspace_snapshot>, state clearly what is not available.',
    '',
    '<workspace_snapshot>',
    JSON.stringify(params.sanitizedContext),
    '</workspace_snapshot>',
  ].join('\n');
}

export function buildParseTextPrompt(params: {
  nowIso: string;
  currencyCode: string;
  walletNames: readonly string[];
  categoryNames: readonly string[];
}): string {
  return [
    'Extract one or more financial transactions from the user text.',
    `Current timestamp: ${params.nowIso}`,
    `Workspace currency: ${params.currencyCode}`,
    `Available wallets: ${JSON.stringify(params.walletNames)}`,
    `Available categories: ${JSON.stringify(params.categoryNames)}`,
    'Return ONLY valid JSON with key "drafts" (array of {type, amount_minor, currency_code, wallet_name, counterparty_wallet_name, category_name, merchant_name, note, occurred_at, split_bill, confidence}).',
    'Handle Indonesian slang accurately ("rb"/"ribu"/"k" = x1000; "jt"/"juta" = x1000000; "ceban" = 10000; "goceng" = 5000; "goban" = 50000; "seceng" = 1000; "setengah juta" = 500000).',
    'Never invent wallets or categories outside the provided lists; return null if unsure.',
  ].join('\n');
}

export function buildParseReceiptPrompt(params: {
  currencyCode: string;
  categoryNames: readonly string[];
}): string {
  return [
    'Parse the provided shopping receipt or bank/QRIS transfer proof into a Kirafin transaction draft.',
    `Workspace currency: ${params.currencyCode}`,
    `Available categories: ${JSON.stringify(params.categoryNames)}`,
    'Return ONLY valid JSON matching {type, amount_minor, fee_minor, currency_code, merchant_name, occurred_at, suggested_category, splits, confidence}.',
    'Use the FINAL PAID GRAND TOTAL for amount_minor and transfer admin fee separately in fee_minor.',
    'Only populate splits when items belong to 2 or more distinct categories summing to amount_minor.',
  ].join('\n');
}

export function buildMonthlyReviewPrompt(params: {
  locale: Locale;
  tone: TonePersona;
  cycleReport: Record<string, unknown>;
}): string {
  return [
    'You are Kira reviewing the workspace budget cycle.',
    `Active language: ${params.locale}`,
    `Tone style: ${TONE_DIRECTIVES[params.tone][params.locale]}`,
    'Using ONLY the numbers inside <cycle_report>, write:',
    '1. One direct verdict on overall cashflow and savings rate.',
    '2. Top 2 spending leaks if present in <cycle_report>.',
    '3. One concrete adjustment for the next cycle with monthly savings impact.',
    'Keep output under 160 words. Never use em dashes or invented numbers.',
    '<cycle_report>',
    JSON.stringify(params.cycleReport),
    '</cycle_report>',
  ].join('\n');
}
