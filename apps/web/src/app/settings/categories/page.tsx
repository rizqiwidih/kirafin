'use client';

import { canMergeCategories } from '@kirafin/core';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createWebRepository } from '../../../db/repository';
import { createWebBrowserSupabaseClient } from '../../../lib/supabase/client';

export default function CategoryMergePage() {
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const repo = createWebRepository();
      const list = await repo.listWorkspaces();
      const target = list[0]?.id;
      if (!target) return;
      setCategories((await repo.listCategories(target)).filter((category) => !category.deletedAt));
    })();
  }, []);

  async function handleMerge() {
    if (!canMergeCategories(sourceId, targetId)) {
      setStatus('Choose two different categories.');
      return;
    }
    const client = createWebBrowserSupabaseClient();
    if (!client) {
      setStatus('Cloud is not configured.');
      return;
    }
    const { error } = await client.rpc('merge_categories', {
      source_id: sourceId,
      target_id: targetId,
    });
    setStatus(error ? error.message : 'Categories merged.');
    if (!error) {
      setSourceId('');
      setTargetId('');
    }
  }

  function renderChips(selected: string, onSelect: (id: string) => void) {
    return (
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => onSelect(category.id)}
            className={`min-h-[44px] rounded-[9px] border px-3 text-xs font-semibold ${
              selected === category.id
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                : 'border-[var(--border-control)] bg-[var(--surface)]'
            }`}
          >
            {category.name}
          </button>
        ))}
      </div>
    );
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8 text-[var(--text-primary)]">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold tracking-tight">Merge categories</h1>
        <Link
          href="/settings"
          className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[var(--border-control)] px-3 text-sm font-semibold"
        >
          Settings
        </Link>
      </div>
      <p className="text-sm text-[var(--text-secondary)]">
        Every transaction, budget, rule, and bill moves to the target category. Owner only.
      </p>

      <section className="flex flex-col gap-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5">
        <span className="text-xs font-semibold uppercase text-[var(--text-muted)]">Source</span>
        {renderChips(sourceId, setSourceId)}
        <span className="text-xs font-semibold uppercase text-[var(--text-muted)]">Target</span>
        {renderChips(targetId, setTargetId)}
        <button
          type="button"
          onClick={() => void handleMerge()}
          className="min-h-[44px] self-start rounded-[14px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
        >
          Merge categories
        </button>
        {status ? <p className="text-xs text-[var(--text-secondary)]">{status}</p> : null}
      </section>
    </main>
  );
}
