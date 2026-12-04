import { createWebRepository } from '../db/repository';
import { createWebBrowserSupabaseClient } from './supabase/client';

const LAST_WEB_USER_ID_KEY = 'kirafin.web.user_id';

// Dexie is a single local database per browser profile. When a different
// Supabase account signs in, the previous account's workspace tables must not
// be reused, so wipe them before the new session reads locally.
export async function ensureWebUserDataOwner(userId: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const previous = window.localStorage.getItem(LAST_WEB_USER_ID_KEY);
  const changed = previous !== null && previous !== userId;
  if (changed) {
    const repo = createWebRepository();
    await repo.clearAllLocalWorkspaceData();
  }
  window.localStorage.setItem(LAST_WEB_USER_ID_KEY, userId);
  return changed;
}

export async function signOutAndWipeWebData(): Promise<void> {
  const client = createWebBrowserSupabaseClient();
  if (client) {
    await client.auth.signOut().catch(() => {});
  }
  const repo = createWebRepository();
  await repo.clearAllLocalWorkspaceData();
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(LAST_WEB_USER_ID_KEY);
  }
}
