import { corsHeaders } from './cors.ts';

export type EdgeErrorCode =
  | 'AI_UPSTREAM_UNAUTHORIZED'
  | 'AI_MODEL_NOT_FOUND'
  | 'SSRF_BLOCKED'
  | 'FORBIDDEN_ROLE'
  | 'ALREADY_MEMBER'
  | 'INVITE_EXPIRED'
  | 'RATE_LIMITED'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'INTERNAL_ERROR';

export function jsonError(
  status: number,
  code: EdgeErrorCode,
  message: string,
  retryable = false,
): Response {
  return new Response(
    JSON.stringify({
      error: {
        code,
        message,
        retryable,
      },
    }),
    {
      status,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
      },
    },
  );
}

export function jsonOk(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}
