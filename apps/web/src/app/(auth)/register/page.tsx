'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, Suspense, useState } from 'react';
import { sanitizeNextPath } from '../../../lib/sanitizeNextPath';
import { createWebBrowserSupabaseClient } from '../../../lib/supabase/client';

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get('next'));

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleSignUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (password.length < 8) {
      setErrorMessage('Use at least 8 characters for your password.');
      return;
    }

    const client = createWebBrowserSupabaseClient();
    if (!client) {
      setErrorMessage('Supabase environment variables are not configured for this web instance.');
      return;
    }

    setIsLoading(true);
    try {
      const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo,
          data: {
            display_name: displayName.trim() || email.trim().split('@')[0],
          },
        },
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      if (data.session) {
        router.push(nextPath);
        router.refresh();
        return;
      }
      setStatusMessage(
        'Account created. Check your inbox to confirm your email before signing in.',
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] px-4 py-10 text-[var(--text-primary)]">
      <main className="mx-auto w-full max-w-md rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-6">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-xl font-bold tracking-tight">Create Kirafin Account</h1>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-control)] px-3 text-sm font-semibold text-[var(--text-secondary)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            Dashboard
          </Link>
        </div>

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

        <form onSubmit={handleSignUp} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-name"
              className="text-sm font-medium text-[var(--text-secondary)]"
            >
              Display Name
            </label>
            <input
              id="register-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-base text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-email"
              className="text-sm font-medium text-[var(--text-secondary)]"
            >
              Email Address
            </label>
            <input
              id="register-email"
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
              htmlFor="register-password"
              className="text-sm font-medium text-[var(--text-secondary)]"
            >
              Password (minimum 8 characters)
            </label>
            <input
              id="register-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create password"
              className="min-h-[44px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-base text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="min-h-[44px] cursor-pointer rounded-[8px] bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {isLoading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[var(--text-secondary)]">
          Already have an account?{' '}
          <Link
            href={`/login?next=${encodeURIComponent(nextPath)}`}
            className="font-semibold text-[var(--accent)] underline underline-offset-2"
          >
            Sign in
          </Link>
        </p>
      </main>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[var(--bg)] px-4 py-10 text-center text-sm text-[var(--text-secondary)]">
          Loading registration form...
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
