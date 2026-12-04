'use client';

import { type AvatarStyle, avatarFrom } from '@kirafin/core';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createWebBrowserSupabaseClient } from '../../lib/supabase/client';

const STYLES: readonly AvatarStyle[] = ['animal', 'food', 'object'];
const BACKGROUNDS = [
  '#7A9A1E',
  '#3F6212',
  '#1C4B3B',
  '#4A2E6B',
  '#7A2E2E',
  '#1F4E79',
  '#5A3E1B',
  '#333333',
] as const;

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
      avatar_bg: bg,
    });
    setStatus(error ? error.message : 'Profile saved.');
  }

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-8 text-[var(--text-primary)]">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold tracking-tight">Profile & avatar</h1>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-control)] px-3 text-sm font-semibold"
        >
          Dashboard
        </Link>
      </div>

      <section className="flex flex-col items-start gap-4 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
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
              className={`min-h-[44px] rounded-[9px] border px-3 text-xs font-semibold ${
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
          className="min-h-[44px] w-full rounded-[14px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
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
                bg === color ? 'border-[var(--accent)]' : 'border-[var(--border-subtle)]'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          className="min-h-[44px] rounded-[14px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
        >
          Save profile
        </button>
        {status ? <p className="text-xs text-[var(--text-secondary)]">{status}</p> : null}
      </section>
    </main>
  );
}
