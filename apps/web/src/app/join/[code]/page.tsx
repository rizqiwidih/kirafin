'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { QrCodeSvg } from '../../../components/QrCodeSvg';
import { createWebBrowserSupabaseClient } from '../../../lib/supabase/client';
import { syncActiveWorkspaceWeb } from '../../../lib/syncEngine';

interface InvitePreview {
  readonly inviteCode: string;
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly workspaceType: string;
  readonly role: 'co_admin' | 'child' | 'viewer';
  readonly assignedWalletCount: number;
  readonly expiresAt: string;
}

export default function JoinByCodePage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const normalizedCode = (params.code ?? '').trim().toUpperCase();

  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !anonKey || supabaseUrl.includes('your-project-ref')) {
      setLoading(false);
      setErrorMessage(
        'Cloud invite preview requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
      );
      return;
    }

    try {
      const response = await fetch(
        `${supabaseUrl}/functions/v1/invite-redeem?code=${encodeURIComponent(normalizedCode)}`,
        {
          headers: {
            apikey: anonKey,
          },
        },
      );
      const body = (await response.json()) as {
        error?: string;
        inviteCode?: string;
        workspaceId?: string;
        workspaceName?: string;
        workspaceType?: string;
        role?: 'co_admin' | 'child' | 'viewer';
        assignedWalletCount?: number;
        expiresAt?: string;
      };
      if (!response.ok || !body.workspaceId) {
        setPreview(null);
        setErrorMessage(body.error ?? 'Invite code is invalid or expired.');
        return;
      }
      setPreview({
        inviteCode: body.inviteCode ?? normalizedCode,
        workspaceId: body.workspaceId,
        workspaceName: body.workspaceName ?? 'Shared Workspace',
        workspaceType: body.workspaceType ?? 'family',
        role: body.role ?? 'viewer',
        assignedWalletCount: body.assignedWalletCount ?? 0,
        expiresAt: body.expiresAt ?? '',
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reach invite service.');
    } finally {
      setLoading(false);
    }
  }, [normalizedCode]);

  useEffect(() => {
    if (!normalizedCode) {
      setLoading(false);
      setErrorMessage('No invite code was provided in the link.');
      return;
    }
    void loadPreview();
  }, [loadPreview, normalizedCode]);

  async function handleJoinWorkspace() {
    setErrorMessage(null);
    setSuccessMessage(null);
    const client = createWebBrowserSupabaseClient();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!client || !supabaseUrl || !anonKey) {
      setErrorMessage('Supabase configuration is missing.');
      return;
    }

    const { data: sessionData } = await client.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) {
      router.push(`/login?next=${encodeURIComponent(`/join/${normalizedCode}`)}`);
      return;
    }

    setJoining(true);
    try {
      const response = await fetch(`${supabaseUrl}/functions/v1/invite-redeem`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: anonKey,
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ code: normalizedCode }),
      });
      const body = (await response.json()) as {
        error?: string;
        workspaceId?: string;
        role?: string;
      };
      if (!response.ok || !body.workspaceId) {
        setErrorMessage(body.error ?? 'Could not redeem invite.');
        return;
      }

      await syncActiveWorkspaceWeb(body.workspaceId);
      setSuccessMessage(`Joined workspace as ${body.role ?? 'member'}. Local sync completed.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Network error while joining.');
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] px-4 py-10 text-[var(--text-primary)]">
      <main className="mx-auto w-full max-w-lg rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h1 className="text-xl font-bold tracking-tight">Workspace Invitation</h1>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-control)] px-3 text-sm font-semibold text-[var(--text-secondary)] hover:opacity-90"
          >
            Dashboard
          </Link>
        </div>

        <p className="mb-4 text-sm text-[var(--text-secondary)]">
          Invite code:{' '}
          <span className="font-mono font-bold text-[var(--text-primary)]">
            {normalizedCode || 'MISSING'}
          </span>
        </p>

        {loading ? (
          <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 text-sm text-[var(--text-secondary)]">
            Checking invitation details...
          </div>
        ) : null}

        {!loading && errorMessage ? (
          <div className="flex flex-col gap-3 rounded-[10px] border border-[var(--danger)] bg-[var(--surface-elevated)] p-4">
            <p className="text-sm text-[var(--danger)]">{errorMessage}</p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void loadPreview()}
                className="min-h-[44px] cursor-pointer rounded-[8px] border border-[var(--border-control)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)]"
              >
                Retry Preview
              </button>
              <Link
                href={`/login?next=${encodeURIComponent(`/join/${normalizedCode}`)}`}
                className="inline-flex min-h-[44px] items-center rounded-[8px] bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
              >
                Sign In to Redeem
              </Link>
            </div>
          </div>
        ) : null}

        {!loading && preview ? (
          <div className="flex flex-col gap-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
            <div>
              <h2 className="text-lg font-bold">{preview.workspaceName}</h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Type: {preview.workspaceType} | Assigned role: {preview.role}
              </p>
              {preview.role === 'child' ? (
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Pre-assigned wallets: {preview.assignedWalletCount}. Only assigned shared wallets
                  are visible to child accounts.
                </p>
              ) : null}
            </div>

            <div className="flex justify-center">
              <QrCodeSvg
                value={preview.inviteCode}
                size={168}
                label={`QR code for ${preview.inviteCode}`}
              />
            </div>

            {successMessage ? (
              <div className="rounded-[8px] border border-[var(--positive)] bg-[var(--surface)] p-3 text-sm text-[var(--positive)]">
                {successMessage}
              </div>
            ) : null}

            <button
              type="button"
              disabled={joining}
              onClick={() => void handleJoinWorkspace()}
              className="min-h-[44px] w-full cursor-pointer rounded-[8px] bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {joining ? 'Joining workspace...' : 'Accept & Join Workspace'}
            </button>
          </div>
        ) : null}
      </main>
    </div>
  );
}
