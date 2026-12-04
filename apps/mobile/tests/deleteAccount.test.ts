import { beforeEach, describe, expect, it, vi } from 'vitest';

const { invoke, wipeLocalData } = vi.hoisted(() => ({
  invoke: vi.fn(),
  wipeLocalData: vi.fn(),
}));

vi.mock('../src/services/supabase', () => ({
  getMobileSupabase: () => ({ functions: { invoke } }),
}));

vi.mock('../src/services/authSession', () => ({
  wipeLocalData,
}));

import { deleteAccount } from '../src/services/deleteAccount';

beforeEach(() => {
  invoke.mockReset();
  wipeLocalData.mockReset();
});

describe('deleteAccount', () => {
  it('invokes the function once and wipes only after confirmation', async () => {
    invoke.mockResolvedValue({ data: { deleted: true }, error: null });

    await deleteAccount();

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('delete-account', { method: 'POST' });
    expect(wipeLocalData).toHaveBeenCalledTimes(1);
  });

  it('surfaces an expired session without touching local data', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: { message: 'Unauthorized', context: { status: 401 } },
    });

    await expect(deleteAccount()).rejects.toThrow('Session expired. Sign in again.');
    expect(wipeLocalData).not.toHaveBeenCalled();
  });

  it('keeps local data intact on a server failure', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: { message: 'Internal failure', context: { status: 500 } },
    });

    await expect(deleteAccount()).rejects.toThrow('Internal failure');
    expect(wipeLocalData).not.toHaveBeenCalled();
  });
});
