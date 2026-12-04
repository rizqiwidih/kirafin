import type { MemberRole, PaydayWeekendShift, WorkspaceType } from '@kirafin/core';
import { create } from 'zustand';

export interface SessionUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
}

export interface WorkspaceSummary {
  readonly id: string;
  readonly name: string;
  readonly type: WorkspaceType;
  readonly role: MemberRole;
  readonly baseCurrency: string;
  readonly paydayDay: number;
  readonly paydayWeekendShift: PaydayWeekendShift;
}

interface SessionState {
  user: SessionUser;
  activeWorkspaceId: string | null;
  activeRole: MemberRole;
  workspaces: WorkspaceSummary[];
  setSessionUser: (user: SessionUser) => void;
  setWorkspaces: (workspaces: WorkspaceSummary[], activeWorkspaceId?: string) => void;
  switchWorkspace: (workspaceId: string) => void;
  clearSession: () => void;
}

const DEFAULT_OFFLINE_USER: SessionUser = {
  id: 'offline-local-user',
  email: '',
  displayName: 'Local Tracker',
  avatarUrl: null,
};

export const useSessionStore = create<SessionState>((set) => ({
  user: DEFAULT_OFFLINE_USER,
  activeWorkspaceId: null,
  activeRole: 'owner',
  workspaces: [],
  setSessionUser: (user) => set({ user }),
  setWorkspaces: (workspaces, preferredId) =>
    set((state) => {
      const targetId = preferredId ?? state.activeWorkspaceId ?? workspaces[0]?.id ?? null;
      const found = workspaces.find((ws) => ws.id === targetId) ?? workspaces[0];
      return {
        workspaces,
        activeWorkspaceId: found?.id ?? null,
        activeRole: found?.role ?? 'owner',
      };
    }),
  switchWorkspace: (workspaceId) =>
    set((state) => {
      const target = state.workspaces.find((ws) => ws.id === workspaceId);
      if (!target) return state;
      return {
        activeWorkspaceId: target.id,
        activeRole: target.role,
      };
    }),
  clearSession: () =>
    set({
      user: DEFAULT_OFFLINE_USER,
      activeWorkspaceId: null,
      activeRole: 'owner',
      workspaces: [],
    }),
}));
