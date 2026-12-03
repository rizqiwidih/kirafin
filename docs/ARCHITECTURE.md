# System Architecture: Kirafin

## 1. Architectural Overview

Kirafin uses a **local-first, offline-capable client architecture** paired with a **managed Supabase backend** and a **shared TypeScript domain core**. Every business calculation (currency arithmetic, budgeting, Safe-to-Spend, forecasting, notification regex parsing, transfer matching, and localization) lives in `packages/core` so mobile, web, and Edge Functions share one deterministic source of truth.

```mermaid
flowchart TB
    subgraph Clients
        M["apps/mobile (Expo React Native: Android & iOS)"]
        W["apps/web (Next.js App Router PWA)"]
        MW["Android Native Modules (NotifListener, ML Kit OCR, Widget, ShareIntent, Biometrics)"]
        M --- MW
    end

    subgraph Shared["Shared Packages"]
        C["packages/core (Math, Parsers, Forecast, Rules, i18n, AI Types)"]
        U["packages/ui (Tokens & Themes)"]
    end

    M --> C
    M --> U
    W --> C
    W --> U

    subgraph LocalStorage["Local Persistence"]
        SQL["Expo SQLite + Drizzle ORM (Mobile)"]
        IDB["IndexedDB / Dexie (Web)"]
    end

    M --> SQL
    W --> IDB

    subgraph Backend["Supabase (Free Tier)"]
        AUTH["Supabase Auth (Email + Google OAuth)"]
        PG["PostgreSQL + Row Level Security"]
        RT["Supabase Realtime"]
        EF["Edge Functions (ai-proxy, ai-models, market-rates, invite-redeem)"]
        VAULT["Encrypted Workspace AI Keys (pgcrypto / Vault)"]
    end

    SQL <-->|"Outbox + Delta Sync"| PG
    IDB <-->|"Outbox + Delta Sync"| PG
    M <--> AUTH
    W <--> AUTH
    M <--> RT
    W <--> RT
    M --> EF
    W --> EF
    EF --> VAULT
    EF -->|"OpenAI-Compatible HTTPS"| LLM["Custom AI Provider (OpenAI / OpenRouter / Groq / Ollama / etc.)"]
    EF -->|"Free FX & Spot APIs"| FX["Market & Exchange Rate APIs"]
```

## 2. Technology Stack

| Layer                | Technology                                                                                                         | Purpose                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Monorepo             | `pnpm` workspaces + Turborepo                                                                                      | Fast dependency resolution, cached builds, shared TypeScript packages                    |
| Mobile App           | Expo SDK (React Native + TypeScript + Expo Router)                                                                 | Android and iOS from one codebase, with Expo Config Plugins for native Android modules   |
| Web App              | Next.js (App Router + TypeScript + Tailwind CSS)                                                                   | Responsive desktop/mobile PWA for analytics, bulk imports, and workspace admin           |
| Local DB (Mobile)    | `expo-sqlite` + Drizzle ORM                                                                                        | Synchronous/fast SQLite storage with typed migrations and local outbox queue             |
| Local DB (Web)       | Dexie.js (IndexedDB)                                                                                               | Offline cache and pending mutation queue in browsers                                     |
| Backend & Sync       | Supabase (PostgreSQL, Auth, Realtime, Edge Functions)                                                              | Managed free-tier Postgres with strict RLS and Deno Edge Functions                       |
| State & Server Cache | Zustand + TanStack Query                                                                                           | Lightweight UI/session state plus reactive local/remote query invalidation               |
| Validation           | Zod                                                                                                                | Shared runtime validation across forms, SQLite writes, API payloads, and AI JSON outputs |
| Local OCR            | Google ML Kit Text Recognition (mobile) / Tesseract.js (web)                                                       | On-device receipt and transfer-screenshot text extraction without API costs              |
| Local Speech         | `@react-native-voice/voice` or `expo-speech-recognition` / Web Speech API                                          | Offline/OS speech-to-text before local or AI parsing                                     |
| Charts               | Victory Native XL / Skia (mobile) + Recharts (web)                                                                 | Crisp interactive financial charts with WCAG-compliant series contrast                   |
| Import / Export      | `papaparse` (CSV), `exceljs` or `xlsx` (Excel), `pdf-lib` / `expo-print` (PDF), `pdfjs-dist` (PDF statement parse) | Cross-platform statement ingestion and report generation                                 |

## 3. Offline-First Sync Architecture

Kirafin prioritizes immediate local writes so logging an expense at a checkout counter never waits on network latency.

### 3.1 Write Path (Local Outbox Pattern)

1. User creates, edits, or soft-deletes a record (all primary keys are **client-generated UUIDv7** for chronological sorting and zero ID collisions).
2. Client writes the mutation inside a local SQLite/IndexedDB transaction, increments `version`, stamps `updated_at` (UTC ISO-8601), and appends an idempotent operation to `sync_outbox`.
3. UI updates instantaneously from the local database.
4. When online (or triggered via Supabase Realtime / foreground resume), the Sync Engine batches pending `sync_outbox` entries and pushes them to Supabase using `upsert` with `id` and `client_mutation_id` idempotency.

### 3.2 Read Path (Delta Pull + Realtime)

1. Client stores `last_synced_at` per `workspace_id`.
2. On sync, client queries rows where `updated_at > last_synced_at` (including tombstones where `deleted_at IS NOT NULL`) and merges them into local SQLite/IndexedDB.
3. Active workspaces subscribe to **Supabase Realtime (`postgres_changes`)** filtered by `workspace_id` so a transaction logged by a partner appears within seconds.

### 3.3 Conflict Resolution Strategy

- **Default rule:** Last-Write-Wins (LWW) per row using monotonic `updated_at` + tie-breaker on `updated_by_device_id`.
- **Financial safety rule:** Wallet balances are **never** reconciled blindly by LWW overwrites. Instead, current wallet balance is derived deterministically from `opening_balance + SUM(non-deleted transactions)` (cached in a materialized/computed column and recomputed after sync), guaranteeing concurrent spending by two family members never drops a transaction's balance impact.

## 4. Monetary Precision Architecture

Floating-point numbers (`IEEE 754` JS `number` decimals) are strictly banned for monetary totals.

- Every monetary amount is stored as an **integer in minor units** (`amount_minor BIGINT`), paired with `currency_code` and currency exponent (`0` for `IDR`/`JPY`, `2` for `USD`/`SGD`/`EUR`, up to `8` for crypto asset unit quantities stored in `quantity_micro` / `NUMERIC(20,8)`).
- All calculations (50/30/20 splits, Safe-to-Spend, FX conversion, split bills, Zakat percentages) run inside `packages/core/src/math/` using integer arithmetic with deterministic half-even or half-up rounding documented per function.

## 5. Custom AI Gateway and Local Fallback Pipeline

### 5.1 Proxy Architecture (Family-Safe Key Storage)

Because workspace admins manage one shared AI configuration for the whole family:

1. Admin submits `base_url`, `api_key`, `model_id`, and `privacy_mode` to Supabase.
2. A Supabase Edge Function encrypts `api_key` using symmetric encryption (`AES-256-GCM` with server-side `AI_KEY_ENCRYPTION_SECRET` stored in Supabase Secrets) and stores only the ciphertext in `workspace_ai_configs`.
3. When any workspace member invokes Kira (Chat, Smart Parse, or Receipt Parse), the client sends the request to `POST /functions/v1/ai-proxy` with the user's Supabase JWT.
4. `ai-proxy` verifies membership and role scope (for `child`, restricting financial context strictly to assigned wallets), decrypts the key in memory, calls `{base_url}/chat/completions`, validates JSON schema if structured mode is requested, and returns only the model response. Raw API keys never return to any client.

### 5.2 Model Discovery

`POST /functions/v1/ai-models` calls `GET {base_url}/models` using the configured (or unsaved test) `base_url` and `api_key`, normalizes the OpenAI `{ data: [{ id }] }` payload, and returns a clean sorted list to the UI. Users can always type a custom model ID manually if the provider omits `/models`.

### 5.3 Receipt & Voice Hybrid Pipeline

```mermaid
flowchart LR
    IMG["Receipt Photo / Shared Transfer Screenshot"] --> OCR["Step 1: On-Device ML Kit OCR (Always Runs Locally)"]
    OCR --> CHECK{"AI Configured & Online?"}
    CHECK -->|No| LP["Local Deterministic Receipt/Transfer Parser (packages/core)"]
    CHECK -->|Yes| VIS{"Does Configured Model Accept Image Input?"}
    VIS -->|Yes & Privacy Mode Off| VCALL["Send Image + Prompt to ai-proxy"]
    VIS -->|No / Fallback / Privacy Mode On| TCALL["Sanitize OCR Text -> Send Text to Primary Model via ai-proxy"]
    VCALL -->|"400/415/Unsupported Vision Error"| TCALL
    LP --> DRAFT["Editable Transaction / Split Draft"]
    TCALL --> DRAFT
    VCALL --> DRAFT
```

This guarantees that configuring a fast text-only model (such as DeepSeek or a local Llama endpoint) still powers accurate receipt parsing by automatically piping local OCR text into the primary model.

## 6. Android Native Capabilities Architecture

Because Expo Go cannot execute custom Android background services, Kirafin uses **Expo Prebuild (CNG / Config Plugins)** to generate native Android bindings cleanly inside `apps/mobile/modules/`:

1. **Notification Listener Module (`kirafin-notification-listener`):** Kotlin `NotificationListenerService` that filters incoming notifications by active package rules (`com.bca`, `id.co.bri.brimo`, `com.gojek.app`, custom packages, etc.), runs regex extraction via shared JSON rule definitions synced from TypeScript, and writes directly to the local SQLite queue (or posts an Undo notification if Auto-Save mode is enabled).
2. **Android Share Intent (`expo-share-intent`):** registers `ACTION_SEND` for `image/*` and `application/pdf` so transfer proofs from WhatsApp/Gallery open directly into Kirafin's parser modal.
3. **Android Home Screen Widget (`react-native-android-widget`):** lightweight native Glance/RemoteViews widget reading cached Safe-to-Spend JSON from SharedPreferences and launching deep links (`kirafin://quick-add`, `kirafin://voice`, `kirafin://scan`).
4. **App Lock (`expo-local-authentication` + `expo-secure-store`):** hardware-backed biometric prompt plus salted PBKDF2 PIN verification stored in Android Keystore / iOS Keychain.
5. **Android NFC E-Money Module (`kirafin-nfc-emoney`):** Kotlin Expo module wrapping `android.nfc.NfcAdapter`, `IsoDep`, and `NfcF` (FeliCa) to execute local read-only APDU/polling commands against Indonesian contactless cards (Mandiri e-money, BCA Flazz Gen 1/2, BNI TapCash, BRI BRIZZI, JakCard, MegaCash, KMT Commuter). Raw hex responses pass straight into pure TypeScript decoders in `packages/core/src/parsers/emoney/` for deterministic balance & history extraction and offline unit testing.
6. **OS Local Reminder Scheduler (`expo-notifications`):** schedules device-local notifications for recurring bills/installments (H-1), budget 80% alerts (once per cycle per category), and credit card / PayLater statement due dates (H-3). Respects lockscreen amount masking (default hidden) and renders localized copy in the active Kira tone persona without requiring remote push servers.
7. **On-Device Wallet Card Media Storage:** cropped custom card backgrounds (`1260 x 794 px`) and custom square logos (`256 x 256 px`) are saved strictly in app-local file storage (mobile `expo-file-system` / web IndexedDB blobs) and never uploaded to Supabase Storage, protecting physical card imagery while synced metadata (`color_token`, `text_color_mode`, `show_name_on_card`, `show_logo_on_card`, `icon_key`) provides consistent fallback rendering on other devices.

## 7. Antigravity Android Development & CI/CD Topology

Kirafin is engineered directly on **Antigravity Android (`aarch64`, ~1.4 GB available RAM)**:

- **On-device (Antigravity Android):** all code editing, `pnpm` package management, TypeScript type-checking, Biome/ESLint linting, Vitest unit/integration tests, Supabase SQL migration authoring, and Next.js / Expo Web dev server verification run locally.
- **In Cloud CI (GitHub Actions Ubuntu `x86_64`):** Android SDK/NDK/Gradle builds (`expo prebuild --platform android && ./gradlew assembleRelease` / `assembleDebug`) run automatically on every push/tag on GitHub's free public-repo runners, publishing installable `.apk` files directly to GitHub Actions Artifacts and Releases.
