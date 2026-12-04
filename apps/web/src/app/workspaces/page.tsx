'use client';

import { generateInviteCode, type WorkspaceEntity, type WorkspaceType } from '@kirafin/core';
import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { QrCodeSvg } from '../../components/QrCodeSvg';
import { createWebRepository } from '../../db/repository';
import type { WorkspaceInviteRecord, WorkspaceMemberRecord } from '../../db/schema';
import { signOutAndWipeWebData } from '../../lib/authSession';
import { syncActiveWorkspaceWeb } from '../../lib/syncEngine';

const LOCAL_USER_ID = 'local-owner';

export default function WorkspacesPage() {
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [workspaces, setWorkspaces] = useState<WorkspaceEntity[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [members, setMembers] = useState<WorkspaceMemberRecord[]>([]);
  const [invites, setInvites] = useState<WorkspaceInviteRecord[]>([]);

  const [newWsName, setNewWsName] = useState('');
  const [newWsType, setNewWsType] = useState<WorkspaceType>('family');
  const [joinCodeInput, setJoinCodeInput] = useState('');

  const loadWorkspaceState = useCallback(async (preferredWorkspaceId?: string | null) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const repo = createWebRepository();
      let list = await repo.listWorkspaces();
      if (list.length === 0) {
        const created = await repo.createWorkspaceWithDefaults({
          name: 'Personal Finance',
          type: 'personal',
          userId: LOCAL_USER_ID,
          locale: 'en',
        });
        await repo.ensureCreatorMembership({
          workspaceId: created.workspace.id,
          userId: LOCAL_USER_ID,
          role: 'owner',
        });
        list = [created.workspace];
      }

      const targetId =
        preferredWorkspaceId && list.some((w) => w.id === preferredWorkspaceId)
          ? preferredWorkspaceId
          : (list[0]?.id ?? null);

      setWorkspaces(list);
      setActiveWorkspaceId(targetId);

      if (targetId) {
        const [wsMembers, wsInvites] = await Promise.all([
          repo.listWorkspaceMembers(targetId),
          repo.listLocalInvites(targetId),
        ]);
        setMembers(wsMembers);
        setInvites(wsInvites);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load workspace settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceState();
  }, [loadWorkspaceState]);

  async function handleCreateWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newWsName.trim()) return;
    setErrorMessage(null);
    try {
      const repo = createWebRepository();
      const created = await repo.createWorkspaceWithDefaults({
        name: newWsName.trim(),
        type: newWsType,
        userId: LOCAL_USER_ID,
        locale: 'en',
      });
      await repo.ensureCreatorMembership({
        workspaceId: created.workspace.id,
        userId: LOCAL_USER_ID,
        role: 'owner',
      });
      setNewWsName('');
      setStatusMessage(`Created workspace "${created.workspace.name}".`);
      await loadWorkspaceState(created.workspace.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not create workspace.');
    }
  }

  async function handleRemoveMember(memberId: string) {
    if (!activeWorkspaceId) return;
    const repo = createWebRepository();
    await repo.removeMember({ workspaceId: activeWorkspaceId, memberId });
    setStatusMessage('Removed workspace member.');
    await loadWorkspaceState(activeWorkspaceId);
  }

  async function handleCreateInvite() {
    if (!activeWorkspaceId) return;
    setErrorMessage(null);
    const repo = createWebRepository();
    const code = generateInviteCode();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await repo.saveLocalInvite({
      workspaceId: activeWorkspaceId,
      inviteCode: code,
      role: 'member',
      createdBy: LOCAL_USER_ID,
      expiresAt,
      maxUses: 5,
    });
    setStatusMessage(`Created invite code ${code}.`);
    await loadWorkspaceState(activeWorkspaceId);
  }

  async function handleSyncNow() {
    if (!activeWorkspaceId) return;
    setErrorMessage(null);
    const res = await syncActiveWorkspaceWeb(activeWorkspaceId);
    if (res.status === 'offline') {
      setStatusMessage('Supabase is not configured yet. Changes remain queued locally.');
    } else if (res.conflictCount > 0) {
      setErrorMessage(`Sync completed with ${res.conflictCount} role or conflict warning.`);
    } else {
      setStatusMessage('Workspace synced cleanly.');
    }
    await loadWorkspaceState(activeWorkspaceId);
  }

  async function handleSignOutAndWipe() {
    await signOutAndWipeWebData();
    setStatusMessage('Signed out and wiped all local workspace tables.');
    await loadWorkspaceState(null);
  }

  const currentRole =
    members.find((member) => member.userId === LOCAL_USER_ID)?.role ?? ('owner' as const);

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex flex-col">
            <p className="font-serif-accent text-lg text-[var(--accent-text)]">
              Shared money, clear roles.
            </p>
            <h1 className="text-lg font-bold tracking-tight">Workspaces & Roles</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
            >
              Dashboard
            </Link>
            <button
              type="button"
              onClick={() => void handleSyncNow()}
              className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
            >
              Sync Now
            </button>
            <button
              type="button"
              onClick={() => void handleSignOutAndWipe()}
              className="min-h-[44px] cursor-pointer rounded-[16px] border border-[var(--danger)] px-3 text-sm font-semibold text-[var(--danger)]"
            >
              Sign Out & Wipe Local Data
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-5 py-6">
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[24px] border border-[var(--danger)] bg-[var(--surface)] p-4 text-sm break-words text-[var(--danger)]"
          >
            {errorMessage}
          </div>
        ) : null}

        {statusMessage ? (
          <div className="rounded-[24px] border border-[var(--positive)] bg-[var(--surface)] p-4 text-sm break-words text-[var(--positive)]">
            {statusMessage}
          </div>
        ) : null}

        {loading ? (
          <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6 text-sm text-[var(--text-secondary)]">
            Loading workspaces, members, and active invitations...
          </section>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="flex flex-col gap-4 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
              <h2 className="text-base font-bold">Workspace Switcher & Create</h2>
              <div className="flex flex-col gap-2">
                {workspaces.map((ws) => {
                  const isActive = ws.id === activeWorkspaceId;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => void loadWorkspaceState(ws.id)}
                      className={`flex min-h-[44px] cursor-pointer items-center justify-between rounded-[16px] border px-4 py-2 text-left text-sm ${
                        isActive
                          ? 'border-[var(--accent)] bg-[var(--surface-elevated)] font-semibold'
                          : 'border-[var(--border-control)] bg-[var(--bg)]'
                      }`}
                    >
                      <span>{ws.name}</span>
                      <span className="text-xs uppercase text-[var(--text-muted)]">{ws.type}</span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleCreateWorkspace} className="mt-2 flex flex-col gap-3">
                <label
                  htmlFor="new-ws-name"
                  className="text-xs font-semibold uppercase text-[var(--text-muted)]"
                >
                  Create Workspace
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="new-ws-name"
                    type="text"
                    value={newWsName}
                    onChange={(e) => setNewWsName(e.target.value)}
                    placeholder="Family Household"
                    className="min-h-[44px] flex-1 rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
                  />
                  <select
                    aria-label="Workspace type"
                    value={newWsType}
                    onChange={(e) => setNewWsType(e.target.value as WorkspaceType)}
                    className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
                  >
                    <option value="personal">Personal</option>
                    <option value="couple">Couple</option>
                    <option value="family">Family</option>
                  </select>
                  <button
                    type="submit"
                    className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
                  >
                    Create
                  </button>
                </div>
              </form>

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <label
                  htmlFor="join-code-input"
                  className="text-xs font-semibold uppercase text-[var(--text-muted)]"
                >
                  Join via Invite Code
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="join-code-input"
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="KRF-XXXXXX"
                    className="min-h-[44px] flex-1 rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 font-mono text-sm"
                  />
                  <Link
                    href={
                      joinCodeInput.trim()
                        ? `/join/${encodeURIComponent(joinCodeInput.trim())}`
                        : '/workspaces'
                    }
                    className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-4 text-sm font-semibold"
                  >
                    Open Invite
                  </Link>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-4 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
              <h2 className="text-base font-bold">Members & Roles</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                One owner keeps membership, invites, and workspace settings. Members read and write
                the shared ledger.
              </p>
              {members.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No members synced yet for this workspace.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {members.map((member) => (
                    <div
                      key={member.id}
                      className="flex flex-col gap-2 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--bg)] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs break-all text-[var(--text-primary)]">
                          {member.userId}
                        </span>
                        <span className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                          {member.role}
                        </span>
                      </div>
                      {currentRole === 'owner' && member.userId !== LOCAL_USER_ID ? (
                        <button
                          type="button"
                          onClick={() => void handleRemoveMember(member.id)}
                          className="min-h-[44px] self-start cursor-pointer rounded-[16px] border border-[var(--danger)] px-3 text-xs font-semibold text-[var(--danger)]"
                        >
                          Remove Member
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <h3 className="text-sm font-bold">Create Invite (Code + Link + QR)</h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Every invite joins as a member.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCreateInvite()}
                    className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
                  >
                    Generate Invite
                  </button>
                </div>

                {invites.length > 0 ? (
                  <div className="mt-4 flex flex-col gap-3">
                    {invites.map((inv) => {
                      const shareUrl =
                        typeof window !== 'undefined'
                          ? `${window.location.origin}/join/${inv.inviteCode}`
                          : `/join/${inv.inviteCode}`;
                      return (
                        <div
                          key={inv.id}
                          className="flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--bg)] p-3"
                        >
                          <div className="flex flex-col gap-1">
                            <span className="font-mono text-sm font-bold">{inv.inviteCode}</span>
                            <span className="text-xs text-[var(--text-secondary)]">
                              Role: {inv.role}
                            </span>
                            <Link
                              href={`/join/${inv.inviteCode}`}
                              className="text-xs font-semibold break-all text-[var(--accent)] underline"
                            >
                              {shareUrl}
                            </Link>
                          </div>
                          <QrCodeSvg
                            value={shareUrl}
                            size={108}
                            label={`Invite ${inv.inviteCode}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
