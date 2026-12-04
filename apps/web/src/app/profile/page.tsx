'use client';

import { type AvatarStyle, avatarFrom } from '@kirafin/core';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createWebBrowserSupabaseClient } from '../../lib/supabase/client';

const STYLES: readonly AvatarStyle[] = ['animal', 'food', 'object'];
const BACKGROUNDS = [
  'var(--avatar-bg-1)',
  'var(--avatar-bg-2)',
  'var(--avatar-bg-3)',
  'var(--avatar-bg-4)',
  'var(--avatar-bg-5)',
  'var(--avatar-bg-6)',
  'var(--avatar-bg-7)',
  'var(--avatar-bg-8)',
] as const;

function resolveBackground(token: string): string {
  if (typeof window === 'undefined') return token;
  if (!token.startsWith('var(')) return token.toLowerCase();
  const name = token.slice(4, -1);
  return (
    getComputedStyle(document.documentElement).getPropertyValue(name).trim().toLowerCase() || token
  );
}

export default function ProfilePage() {
  const [style, setStyle] = useState<AvatarStyle>('animal');
  const [seed, setSeed] = useState('kirafin');
  const [bg, setBg] = useState<string>(BACKGROUNDS[0]);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const client = createWebBrowserSupabaseClient();
    if (!client) return;
    void client.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      setSeed(data.user.id);
      void client
        .from('user_profiles')
        .select('avatar_style, avatar_seed, avatar_bg')
        .eq('id', data.user.id)
        .maybeSingle()
        .then(({ data: profile }) => {
          if (!profile) return;
          if (profile.avatar_style && STYLES.includes(profile.avatar_style as AvatarStyle)) {
            setStyle(profile.avatar_style as AvatarStyle);
          }
          if (profile.avatar_seed) setSeed(profile.avatar_seed);
          if (profile.avatar_bg) setBg(profile.avatar_bg);
        });
    });
  }, []);

  const avatar = avatarFrom(seed, style, bg);

  async function handleSave() {
    const client = createWebBrowserSupabaseClient();
    if (!client) {
      setStatus('Cloud is not configured.');
      return;
    }
    const { data } = await client.auth.getUser();
    if (!data.user) {
      setStatus('Sign in first.');
      return;
    }
    const { error } = await client.from('user_profiles').upsert({
      id: data.user.id,
      display_name: data.user.email?.split('@')[0] ?? 'Kirafin user',
      avatar_style: style,
      avatar_seed: seed,
      avatar_bg: resolveBackground(bg),
    });
    setStatus(error ? error.message : 'Profile saved.');
  }

  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-5 py-8 text-[var(--text-primary)]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-serif-accent text-lg text-[var(--accent-text)]">
            A face for your ledger.
          </p>
          <h1 className="text-xl font-bold tracking-tight">Profile & avatar</h1>
        </div>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] px-3 text-sm font-semibold"
        >
          Dashboard
        </Link>
      </div>

      <section className="flex flex-col items-start gap-4 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
        <div
          className="flex h-20 w-20 items-center justify-center rounded-full text-4xl"
          style={{ backgroundColor: avatar.color }}
        >
          {avatar.emoji}
        </div>

        <div className="flex flex-wrap gap-2">
          {STYLES.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setStyle(option)}
              className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${
                style === option
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                  : 'border-[var(--border-control)] bg-[var(--surface-elevated)]'
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={seed}
          onChange={(e) => setSeed(e.target.value)}
          className="min-h-[44px] w-full rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
        />

        <div className="flex flex-wrap gap-2">
          {BACKGROUNDS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Background ${color}`}
              onClick={() => setBg(color)}
              style={{ backgroundColor: color }}
              className={`h-11 w-11 rounded-full border-2 ${
                resolveBackground(bg) === resolveBackground(color)
                  ? 'border-[var(--accent)]'
                  : 'border-[var(--border-subtle)]'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          className="min-h-[44px] rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
        >
          Save profile
        </button>
        {status ? <p className="text-xs text-[var(--text-secondary)]">{status}</p> : null}
      </section>
    </main>
  );
}
