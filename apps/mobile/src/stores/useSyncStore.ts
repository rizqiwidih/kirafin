import { create } from 'zustand';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

interface SyncState {
  status: SyncStatus;
  pendingOutboxCount: number;
  lastSyncedAtByWorkspace: Record<string, string>;
  lastError: string | null;
  setSyncStatus: (status: SyncStatus, error?: string | null) => void;
  setPendingOutboxCount: (count: number) => void;
  markWorkspaceSynced: (workspaceId: string, syncedAtIso: string) => void;
  clearSyncState: () => void;
}

export const useSyncStore = create<SyncState>((set) => ({
  status: 'offline',
  pendingOutboxCount: 0,
  lastSyncedAtByWorkspace: {},
  lastError: null,
  setSyncStatus: (status, lastError = null) => set({ status, lastError }),
  setPendingOutboxCount: (pendingOutboxCount) => set({ pendingOutboxCount }),
  markWorkspaceSynced: (workspaceId, syncedAtIso) =>
    set((state) => ({
      status: 'idle',
      lastError: null,
      lastSyncedAtByWorkspace: {
        ...state.lastSyncedAtByWorkspace,
        [workspaceId]: syncedAtIso,
      },
    })),
  clearSyncState: () =>
    set({
      status: 'offline',
      pendingOutboxCount: 0,
      lastSyncedAtByWorkspace: {},
      lastError: null,
    }),
}));
