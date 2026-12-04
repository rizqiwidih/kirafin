'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, Suspense, useState } from 'react';
import { ensureWebUserDataOwner } from '../../../lib/authSession';
import { sanitizeNextPath } from '../../../lib/sanitizeNextPath';
import { createWebBrowserSupabaseClient } from '../../../lib/supabase/client';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get('next'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleEmailSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const client = createWebBrowserSupabaseClient();
    if (!client) {
      setErrorMessage('Supabase environment variables are not configured for this web instance.');
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      if (data.user) {
        await ensureWebUserDataOwner(data.user.id);
      }
      setStatusMessage('Signed in. Opening your workspace...');
      router.push(nextPath);
      router.refresh();
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setErrorMessage(null);
    const client = createWebBrowserSupabaseClient();
    if (!client) {
      setErrorMessage('Supabase environment variables are not configured for this web instance.');
      return;
    }

    setIsLoading(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (error) {
        setErrorMessage(error.message);
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] px-4 py-10 text-[var(--text-primary)]">
      <main className="mx-auto w-full max-w-md rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-xl font-bold tracking-tight">Sign In to Kirafin</h1>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-control)] px-3 text-sm font-semibold text-[var(--text-secondary)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            Dashboard
          </Link>
        </div>

        <p className="mb-5 text-sm text-[var(--text-secondary)]">
          Sign in to sync workspaces, shared family wallets, and encrypted provider keys across
          devices.
        </p>

        {errorMessage ? (
          <div
            role="alert"
            className="mb-4 rounded-[8px] border border-[var(--danger)] bg-[var(--surface-elevated)] p-3 text-sm text-[var(--danger)]"
          >
            {errorMessage}
          </div>
        ) : null}

        {statusMessage ? (
          <div className="mb-4 rounded-[8px] border border-[var(--positive)] bg-[var(--surface-elevated)] p-3 text-sm text-[var(--positive)]">
            {statusMessage}
          </div>
        ) : null}

        <form onSubmit={handleEmailSignIn} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-email"
              className="text-sm font-medium text-[var(--text-secondary)]"
            >
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-base text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-password"
              className="text-sm font-medium text-[var(--text-secondary)]"
            >
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-base text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="min-h-[44px] cursor-pointer rounded-[8px] bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {isLoading ? 'Signing in...' : 'Sign In with Email'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-[var(--text-muted)]">
          <span className="h-px flex-1 bg-[var(--border-subtle)]" />
          <span>or</span>
          <span className="h-px flex-1 bg-[var(--border-subtle)]" />
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={handleGoogleSignIn}
          className="min-h-[44px] w-full cursor-pointer rounded-[8px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          Continue with Google
        </button>

        <p className="mt-6 text-center text-sm text-[var(--text-secondary)]">
          New to Kirafin?{' '}
          <Link
            href={`/register?next=${encodeURIComponent(nextPath)}`}
            className="font-semibold text-[var(--accent)] underline underline-offset-2"
          >
            Create an account
          </Link>
        </p>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[var(--bg)] px-4 py-10 text-center text-sm text-[var(--text-secondary)]">
          Loading sign-in form...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
