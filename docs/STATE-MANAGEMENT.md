# State Management: Kirafin

Kirafin separates state strictly into four layers so offline data never gets out of sync with UI controls or auth sessions.

## 1. The Four State Layers

| Layer                               | Library / Mechanism                                                         | Scope                                                                                                                  | Persistence                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **1. Domain & Ledger Data**         | Expo SQLite + Drizzle (Mobile) / Dexie IndexedDB (Web) + **TanStack Query** | Wallets, transactions, splits, budgets, bills, goals, debts, assets, rules                                             | Persistent on-device + synced to Supabase                                    |
| **2. Ephemeral UI & Session State** | **Zustand** (with `persist` middleware only for non-sensitive preferences)  | Active `workspace_id`, balance visibility toggle, active filters, quick-add sheet state, theme, language, tone persona | Memory (plus AsyncStorage/localStorage for theme/locale/tone)                |
| **3. Security & App Lock State**    | Zustand (memory-only) + `expo-secure-store`                                 | `isLocked`, `lastBackgroundedAt`, biometric availability, PIN verification status                                      | Never persisted unlocked; PIN hash stays in Keystore/Keychain                |
| **4. Form & Draft State**           | React Hook Form + Zod resolver                                              | Keypad input, split bill participants, notification rule editor, AI provider settings                                  | Component lifecycle (or `draft_transactions` table for queued notifications) |

## 2. Zustand Stores Specification

Keep stores small, typed, and single-responsibility. Never mirror full transaction arrays inside Zustand.

### `useSessionStore`

- `user`: authenticated Supabase user profile (`id`, `email`, `displayName`, `avatarUrl`).
- `activeWorkspaceId`: currently selected workspace UUID.
- `activeRole`: `'admin' | 'co_admin' | 'child' | 'viewer'` for the active workspace.
- `workspaces`: lightweight list of workspaces the user belongs to (`id`, `name`, `type`, `role`).
- Action `switchWorkspace(workspaceId)`: updates `activeWorkspaceId`, cancels in-flight queries for the old workspace, invalidates TanStack Query workspace keys, and rebinds the Supabase Realtime channel.

### `usePrivacyStore`

- `isBalanceVisible`: **always initializes to `false`** on every cold start (honoring default hidden balance `••••••`).
- `toggleBalanceVisibility()`: flips visibility for the current active session; resets to `false` automatically when the app locks after background timeout.

### `usePreferencesStore` (persisted locally + synced to `user_preferences`)

- `themeMode`: `'system' | 'dark' | 'light'`
- `localeMode`: `'system' | 'id' | 'en'` (resolved against device locale on startup)
- `tonePersona`: `'silly' | 'professional' | 'formal_brief' | 'casual_friendly' | 'toxic'`
- `gamificationEnabled`: `boolean` (default `true`)
- `fxTickerEnabled`: `boolean` (default `true`; toggles compact Home header FX ticker backed by cached `market_rates`)
- `autoNotifEnabled`: `boolean` (Android only, default `false` until user grants Notification Access permission)
- `autoNotifMode`: `'auto_save' | 'draft_queue'` (default `'draft_queue'` until toggled)
- `reminderPromptDismissed`: `boolean` (default `false`; tracks whether the guided due-date notification permission bottom sheet was dismissed)
- `remindRecurringBillsH1`: `boolean` (default `true`; OS local alert 1 day before recurring bills/installments)
- `remindBudget80Pct`: `boolean` (default `true`; OS local alert once per cycle when any category reaches 80% budget)
- `remindCreditDueH3`: `boolean` (default `true`; OS local alert 3 days before credit card / PayLater `due_day`)
- `showAmountInReminderNotif`: `boolean` (default `false`; keeps lockscreen reminder notifications masked without exact rupiah totals unless explicitly enabled)

### `useLockStore` (Mobile only, memory-only)

- `isLocked`: `boolean` (defaults to `true` whenever a PIN is configured and the app starts or resumes past `lockTimeoutSeconds`, default 60s).
- `failedAttempts`: integer counter with exponential cooldown after 5 wrong PIN entries.

### `useSyncStore`

- `status`: `'idle' | 'syncing' | 'offline' | 'error'`
- `pendingOutboxCount`: integer count of unpushed local mutations.
- `lastSyncedAt`: ISO timestamp per workspace.
- `lastError`: sanitized error message for retry banner.

## 3. TanStack Query Key Convention

All local DB reads are wrapped in TanStack Query hooks so mobile and web share identical cache invalidation and loading/error/empty states:

```ts
export const queryKeys = {
  wallets: (wsId: string) => ['ws', wsId, 'wallets'] as const,
  transactions: (wsId: string, filters: TransactionFilter) =>
    ['ws', wsId, 'transactions', filters] as const,
  budgets: (wsId: string, cycleKey: string) => ['ws', wsId, 'budgets', cycleKey] as const,
  forecast: (wsId: string, cycleKey: string) => ['ws', wsId, 'forecast', cycleKey] as const,
  analytics: (wsId: string, range: string) => ['ws', wsId, 'analytics', range] as const,
  goals: (wsId: string) => ['ws', wsId, 'goals'] as const,
  debts: (wsId: string) => ['ws', wsId, 'debts'] as const,
  bills: (wsId: string) => ['ws', wsId, 'bills'] as const,
  assets: (wsId: string) => ['ws', wsId, 'assets'] as const,
  notifQueue: (wsId: string) => ['ws', wsId, 'notifQueue'] as const,
  members: (wsId: string) => ['ws', wsId, 'members'] as const,
  aiConfig: (wsId: string) => ['ws', wsId, 'aiConfig'] as const,
};
```

## 4. Optimistic Mutations & Sync Flow

Every write follows this deterministic lifecycle:

1. Validate payload with the shared Zod schema from `@kirafin/core`.
2. Execute the write against local SQLite (mobile) or Dexie (web) AND insert an outbox entry in the same local transaction.
3. Recompute derived wallet balance locally immediately.
4. Call `queryClient.invalidateQueries({ queryKey: ['ws', workspaceId] })` for affected domains (transactions, wallets, budgets, forecast).
5. Trigger `syncEngine.schedulePush()` (debounced 500 ms when online; queued silently when offline).
6. Update the Android Home Screen Widget snapshot (mobile only) whenever liquid balance or Safe-to-Spend changes.

## 5. Realtime Invalidation Rules

- Only the **currently active workspace** holds an open Supabase Realtime subscription to avoid excessive mobile battery/socket usage.
- On receiving a Realtime `INSERT`, `UPDATE`, or `DELETE` event whose `updated_by_device_id !== currentDeviceId`, the Sync Engine merges the row into local storage and invalidates only the affected query keys.
- Switching workspaces cleanly unsubscribes from the previous channel before subscribing to the new one.

## 6. Role-Scoped Query Safety

For `child` role sessions, **both** Supabase RLS (server-side enforcement) and local SQLite/Dexie query wrappers filter `wallets` and `transactions` by `wallet_id IN (assignedWalletIds)`. Switching from an `admin` account to a `child` account on the same device clears local SQLite/Dexie workspace tables on sign-out to prevent residual data leakage.
