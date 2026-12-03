# API Specification: Kirafin

Kirafin combines direct **Supabase PostgREST + Realtime** access for synced ledger tables (protected by PostgreSQL RLS) with **four Supabase Edge Functions** for secret-bearing, privileged, or cross-origin operations.

Base URLs:

- PostgREST: `${SUPABASE_URL}/rest/v1`
- Edge Functions: `${SUPABASE_URL}/functions/v1`

All authenticated requests pass:

```http
Authorization: Bearer <supabase-jwt>
apikey: <supabase-anon-key>
Content-Type: application/json
```

---

## 1. Sync & Ledger Endpoints (Supabase PostgREST)

### 1.1 Delta Pull (Per Workspace)

Clients fetch changes per table where `updated_at > last_pulled_at`:

```http
GET /rest/v1/transactions?workspace_id=eq.<ws_id>&updated_at=gt.<iso_ts>&order=updated_at.asc&limit=500
```

- Returns both active rows and soft-deleted tombstones (`deleted_at IS NOT NULL`) so deletions propagate across devices.
- Paginate with `Range` headers if a workspace exceeds 500 modified rows since last sync.

### 1.2 Idempotent Mutation Push

Clients push batched outbox entries using `Prefer: resolution=merge-duplicates,return=representation`:

```http
POST /rest/v1/transactions
Prefer: resolution=merge-duplicates,return=representation
```

- Client supplies UUIDv7 `id`, `version`, `updated_at`, and `updated_by_device_id`.
- RLS rejects unauthorized mutations (for example a `viewer` write or a `child` writing to an unassigned wallet) with HTTP `403`.

### 1.3 Realtime Subscription

Clients open one WebSocket channel for the active workspace:

- Channel name: `workspace:<workspace_id>`
- Filter: `workspace_id=eq.<workspace_id>` across `wallets`, `transactions`, `budgets`, `goals`, `debts_receivables`, `bills_subscriptions`, `workspace_members`.

---

## 2. Edge Function: Workspace AI Config & Proxy (`ai-proxy`)

### 2.1 Save or Update Workspace AI Config (Admin Only)

`POST /functions/v1/ai-proxy/config`

**Request Body:**

```json
{
  "workspace_id": "0195a...",
  "base_url": "https://openrouter.ai/api/v1",
  "api_key": "sk-or-v1-...",
  "model_id": "google/gemini-2.5-flash",
  "privacy_mode": true,
  "is_enabled": true
}
```

- If `api_key` is omitted on an update, the existing encrypted key is preserved.
- Server validates caller role is `admin`, validates `base_url` against SSRF rules (must be `https://`, non-private IP, unless `AI_PROXY_ALLOW_LOCALHOST=true` in self-hosted dev), encrypts `api_key` with `AES-256-GCM`, and stores `api_key_last4`.

**Response (`200 OK`):**

```json
{
  "workspace_id": "0195a...",
  "base_url": "https://openrouter.ai/api/v1",
  "api_key_last4": "9f2a",
  "model_id": "google/gemini-2.5-flash",
  "privacy_mode": true,
  "is_enabled": true,
  "updated_at": "2026-12-03T04:00:00Z"
}
```

### 2.2 Delete Workspace AI Config (Admin Only)

`DELETE /functions/v1/ai-proxy/config?workspace_id=<ws_id>`
Returns `{ "deleted": true }`.

### 2.3 Execute Kira AI Action (`POST /functions/v1/ai-proxy`)

Supports four structured tasks through one unified OpenAI-compatible gateway:

**Request Body:**

```json
{
  "workspace_id": "0195a...",
  "task": "chat | parse_text | parse_receipt | monthly_review",
  "locale": "id",
  "tone": "toxic",
  "privacy_mode_override": null,
  "messages": [{ "role": "user", "content": "Bulan ini paling boros di kategori apa?" }],
  "context_snapshot": {
    "currency": "IDR",
    "cycle_label": "2026-11-25 to 2026-12-24",
    "safe_to_spend_daily_minor": 85000,
    "category_totals": [
      { "category": "Food & Drink", "spent_minor": 1850000, "budget_minor": 1500000 }
    ]
  },
  "receipt_payload": {
    "ocr_text": "INDOMARET ... TOTAL 47.500",
    "image_base64": null
  }
}
```

**Execution Rules inside `ai-proxy`:**

1. Verify Supabase JWT and confirm user belongs to `workspace_id`.
2. Load encrypted key from `workspace_ai_configs` and verify `is_enabled = true`.
3. Enforce effective privacy mode: `effectivePrivacy = workspaceConfig.privacy_mode || request.privacy_mode_override === true` (if admin turned Privacy Mode off, user can still toggle it on locally, or admin disables globally via Settings). When Privacy Mode is on, strip `image_base64`, mask merchant/bank names, and allow only sanitized `ocr_text` and aggregated totals.
4. Call `${normalizedBaseUrl}/chat/completions` with `Authorization: Bearer <decrypted_key>` and `model: config.model_id`.
5. **Automatic Vision-to-OCR fallback:** if `task === "parse_receipt"` includes `image_base64` and the upstream provider returns HTTP `400`, `404`, `415`, or `422` indicating image/multimodal input is unsupported by the chosen model, `ai-proxy` automatically retries once using `receipt_payload.ocr_text` (extracted locally on-device via ML Kit / Tesseract) with the text-only prompt!
6. For `parse_text` and `parse_receipt`, validate the model JSON output against Kirafin's Zod draft schema before returning.

**Response (`200 OK`):**

```json
{
  "task": "parse_receipt",
  "used_fallback_ocr": true,
  "model": "deepseek-chat",
  "reply": null,
  "drafts": [
    {
      "type": "expense",
      "amount_minor": 47500,
      "currency_code": "IDR",
      "merchant_name": "Indomaret",
      "suggested_category": "Groceries",
      "occurred_at": "2026-12-03T04:15:00Z",
      "splits": [
        { "category": "Groceries", "amount_minor": 32500, "note": "Milk & Bread" },
        { "category": "Snacks", "amount_minor": 15000, "note": "Coffee bottle" }
      ],
      "confidence": 0.91
    }
  ],
  "usage": { "prompt_tokens": 412, "completion_tokens": 118 }
}
```

---

## 3. Edge Function: Dynamic Model Discovery (`ai-models`)

`POST /functions/v1/ai-models` (Workspace Admin only)

Allows admins to test a custom Base URL and fetch all callable models before or after saving.

**Request Body:**

```json
{
  "workspace_id": "0195a...",
  "base_url": "https://api.groq.com/openai/v1",
  "api_key": "gsk_..."
}
```
If `api_key` is omitted, `ai-models` uses the workspace's stored encrypted key.

**Upstream Call:**

- Normalizes trailing slashes and calls `GET ${normalizedBaseUrl}/models` with `Authorization: Bearer <key>` (timeout 15s).
- Accepts both standard OpenAI `{ data: [{ id, owned_by }] }` and array responses `[{ id }]`.

**Response (`200 OK`):**

```json
{
  "models": [
    { "id": "llama-3.3-70b-versatile", "owned_by": "Meta" },
    { "id": "meta-llama/llama-4-scout-17b-16e-instruct", "owned_by": "Meta" }
  ],
  "provider_supports_models_endpoint": true
}
```
If upstream returns `404` or `405`, returns `{ "models": [], "provider_supports_models_endpoint": false }` with HTTP `200` so the UI cleanly prompts manual model ID entry without crashing.

---

## 4. Edge Function: Workspace Invites (`invite-redeem`)

### 4.1 Preview Invite (Before Joining)

`GET /functions/v1/invite-redeem?code=KRF-8X92P1`
Returns safe non-sensitive preview: `{ "workspace_name": "Keluarga Budi", "workspace_type": "family", "role": "child", "expires_at": "..." }`.

### 4.2 Accept Invite

`POST /functions/v1/invite-redeem`

```json
{ "invite_code": "KRF-8X92P1" }
```
Atomically verifies code is not expired, revoked, or exhausted, inserts `workspace_members`, inserts any pre-configured `child_wallet_assignments` if `role === 'child'`, increments `used_count`, and returns `{ "workspace_id": "...", "role": "child" }`.

---

## 5. Edge Function: Market & FX Rates (`market-rates`)

`GET /functions/v1/market-rates?symbols=FX:USD_IDR,FX:SGD_IDR,CRYPTO:BTC_IDR,GOLD:XAU_IDR_GRAM`

- Reads `market_rates` cache table in PostgreSQL.
- Refreshes stale entries (FX TTL: 6 hours; crypto/gold TTL: 30 minutes) from configured free public APIs.
- Always returns stale cached values with `stale: true` if an upstream free API is rate-limited or unreachable, so client screens never break.
- Clients layer `investment_holdings.manual_price_minor` on top of API rates whenever a user sets a manual override.

---

## 6. Standardized Error Envelope

All Edge Functions return consistent JSON errors:

```json
{
  "error": {
    "code": "AI_UPSTREAM_UNAUTHORIZED | AI_MODEL_NOT_FOUND | SSRF_BLOCKED | FORBIDDEN_ROLE | INVITE_EXPIRED | RATE_LIMITED | VALIDATION_ERROR",
    "message": "Human-readable diagnostic summary",
    "retryable": false
  }
}
```

| HTTP Status | Meaning                                                                   |
| ----------- | ------------------------------------------------------------------------- |
| `400`       | Invalid request schema or malformed Base URL                              |
| `401`       | Missing or expired Supabase JWT                                           |
| `403`       | Insufficient workspace role (e.g. non-admin saving AI config)             |
| `404`       | Resource or invite code not found                                         |
| `422`       | Upstream AI returned malformed output or unsupported model                |
| `429`       | Per-workspace rate limit exceeded (default 30 AI calls/min per workspace) |
| `502`       | Upstream custom AI Base URL unreachable or timed out                      |
