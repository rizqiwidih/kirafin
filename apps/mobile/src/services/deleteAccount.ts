import { wipeLocalData } from './authSession';
import { getMobileSupabase } from './supabase';

export async function deleteAccount(): Promise<void> {
  const client = getMobileSupabase();
  if (!client) {
    throw new Error('Cloud session is not configured.');
  }

  const { data, error } = await client.functions.invoke('delete-account', {
    method: 'POST',
  });

  if (error) {
    const context = 'context' in error ? error.context : undefined;
    const status =
      context &&
      typeof context === 'object' &&
      'status' in context &&
      typeof context.status === 'number'
        ? context.status
        : undefined;
    if (status === 401) {
      throw new Error('Session expired. Sign in again.');
    }
    throw new Error(error.message || 'Could not delete the account.');
  }

  const confirmed =
    data !== null && typeof data === 'object' && 'deleted' in data && data.deleted === true;
  if (!confirmed) {
    throw new Error('Account deletion was not confirmed.');
  }

  await wipeLocalData();
}
