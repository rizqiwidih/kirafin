# Folder Structure: Kirafin

Kirafin is organized as a **pnpm + Turborepo monorepo** with strict dependency boundaries: apps may import from `packages/*`, `packages/ui` may import types from `packages/core`, and `packages/core` must have zero React, DOM, or React Native dependencies so it runs cleanly in Node tests, Expo, Next.js, and Deno Edge Functions.

## Complete Monorepo Tree

```text
Kirafin/
├── .github/
│   └── workflows/
│       ├── ci.yml                        # Lint, typecheck, unit tests, web build
│       ├── android-apk.yml               # Expo prebuild + Gradle APK build & artifact upload
│       └── supabase-check.yml            # SQL migration lint & RLS verification
├── apps/
│   ├── mobile/                           # React Native (Expo Router) app
│   │   ├── app/                          # File-based Expo Router screens
│   │   │   ├── (auth)/                   # login.tsx, register.tsx, pin-lock.tsx
│   │   │   ├── (tabs)/                   # index.tsx (Home), transactions.tsx, budget.tsx, wallets.tsx
│   │   │   ├── quick-add/                # keypad.tsx, voice.tsx, scan.tsx, split-bill.tsx
│   │   │   ├── ai/                       # chat.tsx, settings.tsx
│   │   │   ├── reports/                  # index.tsx, calendar.tsx, forecast.tsx, health-score.tsx
│   │   │   ├── planning/                 # goals.tsx, debts.tsx, bills.tsx, investments.tsx, pockets.tsx
│   │   │   ├── workspace/                # switcher.tsx, members.tsx, invite.tsx, join.tsx
│   │   │   ├── wallets/                  # add.tsx (preset wizard), edit.tsx (General/Appearance), scan-emoney.tsx
│   │   │   ├── notifications/            # rules.tsx, queue.tsx
│   │   │   ├── import-export/            # index.tsx
│   │   │   ├── settings/                 # index.tsx, appearance.tsx, reminders.tsx, security.tsx, language-tone.tsx
│   │   │   └── _layout.tsx               # Root provider stack + AppLock gate + ShareIntent handler
│   │   ├── assets/                       # Adaptive icons, splash, fonts
│   │   ├── modules/                      # Custom Expo native modules (Kotlin / Swift)
│   │   │   ├── kirafin-notif-listener/   # Android NotificationListenerService bridge
│   │   │   └── kirafin-nfc-emoney/       # Android NfcAdapter IsoDep/NfcF Indonesian e-money APDU reader
│   │   ├── src/
│   │   │   ├── components/               # Mobile UI primitives, Keypad, Charts, Cards, WalletCardPreview
│   │   │   ├── db/                       # Expo SQLite client, Drizzle schema, outbox sync engine
│   │   │   ├── hooks/                    # Mobile hooks (useSync, useBiometrics, useLocalOcr, useSpeech)
│   │   │   ├── services/                 # Supabase client, notification rule bridge, reminderScheduler, widget data writer
│   │   │   ├── stores/                   # Zustand UI/session/privacy/lock stores
│   │   │   └── widget/                   # Android Home Screen Widget component & task handler
│   │   ├── app.config.ts                 # Expo config + native plugins
│   │   ├── .env.example
│   │   └── package.json
│   └── web/                              # Next.js (App Router) companion PWA
│       ├── public/                       # PWA manifest, icons, service worker
│       ├── src/
│       │   ├── app/                      # Next.js routes mirroring mobile domains
│       │   │   ├── (auth)/               # login/, register/, callback/
│       │   │   ├── (dashboard)/          # layout.tsx (sidebar shell), page.tsx, transactions/,
│       │   │   │                         # budget/, wallets/, reports/, forecast/, planning/,
│       │   │   │                         # ai/, import-export/, workspace/, settings/
│       │   │   └── join/[code]/          # Deep-link workspace invite landing page
│       │   ├── components/               # Desktop sidebar shell, tables, charts, import wizards
│       │   ├── db/                       # Dexie IndexedDB mirror + outbox sync adapter
│       │   ├── hooks/                    # Web hooks (useSync, useWebSpeech, useTesseractOcr)
│       │   ├── lib/                      # Supabase SSR/browser clients, PDF/Excel helpers
│       │   └── stores/                   # Zustand UI/session stores
│       ├── next.config.ts
│       ├── .env.example
│       └── package.json
├── packages/
│   ├── core/                             # Pure TypeScript domain & business logic (0 UI deps)
│   │   ├── src/
│   │   │   ├── math/                     # Minor-unit money ops, rounding, FX conversion, installments
│   │   │   ├── budget/                   # 50/30/20 engine, Safe-to-Spend, payday cycle calculator
│   │   │   ├── analytics/                # Cashflow forecast, health score (0-100), latte factor, anomalies
│   │   │   ├── planning/                 # Dynamic emergency fund, zakat/charity/tax splitter, split bill
│   │   │   ├── parsers/                  # Bank notification regex engine, local receipt OCR parser,
│   │   │   │                             # local voice text parser, CSV/XLSX/PDF statement normalizer,
│   │   │   │                             # Indonesian NFC e-money APDU/FeliCa decoders (emoney/),
│   │   │   │                             # internal transfer matcher & duplicate hash detector
│   │   │   ├── ai/                       # OpenAI-compatible types, context summarizer, privacy redactor,
│   │   │   │                             # prompt builders, Zod structured output validators
│   │   │   ├── i18n/                     # Bilingual (id/en) dictionaries x 5 tone personas
│   │   │   ├── schemas/                  # Zod schemas for all domain entities & sync mutations
│   │   │   ├── permissions/              # Role matrix helpers (admin/co_admin/child/viewer)
│   │   │   └── index.ts
│   │   ├── tests/                        # Vitest test suites (strict 100% financial math coverage)
│   │   └── package.json
│   └── ui/                               # Shared design system tokens (platform-agnostic)
│       ├── src/
│       │   ├── tokens/                   # colors.ts, typography.ts, spacing.ts, radii.ts, motion.ts
│       │   ├── themes/                   # dark.ts, light.ts (WCAG-verified pairings)
│       │   └── index.ts
│       └── package.json
├── supabase/
│   ├── migrations/                       # Ordered timestamped SQL migrations (tables, indexes, RLS)
│   ├── functions/
│   │   ├── _shared/                      # CORS, JWT auth helper, AES-GCM crypto, OpenAI fetch wrapper
│   │   ├── ai-proxy/                     # Authenticated OpenAI-compatible chat/vision/parse proxy
│   │   ├── ai-models/                    # Fetch /models list for admin custom base URL
│   │   ├── market-rates/                 # Free FX + gold/crypto/stock spot rate fetcher + cache
│   │   └── invite-redeem/                # Validate & accept invite code/link/QR token
│   ├── seed.sql                          # Default system categories & built-in Indonesian bank rules
│   └── config.toml
├── docs/                                 # Product, architecture, UI, QA, and ops specifications
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── FOLDER-STRUCTURE.md
│   ├── DATABASE.md
│   ├── API.md
│   ├── STATE-MANAGEMENT.md
│   ├── ENV.md
│   ├── DESIGN-SYSTEM.md
│   ├── UI-SPEC.md
│   ├── USER-FLOW.md
│   ├── STYLE-GUIDE.md
│   ├── COPYWRITING.md
│   ├── ROADMAP.md
│   ├── TASKS.md
│   ├── PROGRESS.md
│   ├── LESSONS.md
│   ├── PROMPTS.md
│   ├── TEST-PLAN.md
│   └── DEPLOYMENT.md
├── AGENTS.md
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE                               # MIT License
├── README.md
├── SECURITY.md
├── biome.json                            # Formatter + linter config
├── package.json                          # Root workspace scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── turbo.json
```

## Module Boundary Rules

1. **`packages/core` stays runtime-agnostic:** no `window`, no `react-native`, no `expo-*`, no `fs` imports in core math/parser modules. File readers live in app adapters and pass raw strings/buffers into `packages/core`.
2. **Feature cohesion inside apps:** UI components specific to a single flow live beside their screen or in `src/components/<domain>/`; reusable controls live in `src/components/ui/`.
3. **Single SQL source of truth:** every Supabase table change goes through a new file in `supabase/migrations/` and updates the corresponding Drizzle (`apps/mobile/src/db/`) and Dexie (`apps/web/src/db/`) schemas in the same commit.
4. **No secret files tracked in Git:** only `.env.example` files are committed. Real `.env`, `.env.local`, and signing keystores are gitignored.
