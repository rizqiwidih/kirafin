import { createWebRepository } from '../db/repository';
import { createWebBrowserSupabaseClient } from './supabase/client';

export async function signOutAndWipeWebData(): Promise<void> {
  const client = createWebBrowserSupabaseClient();
  if (client) {
    await client.auth.signOut().catch(() => {});
  }
  const repo = createWebRepository();
  await repo.clearAllLocalWorkspaceData();
}
