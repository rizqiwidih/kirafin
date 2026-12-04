'use client';

import { WORKSPACE_AI_PROVIDER_PRESETS } from '@kirafin/core';
import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { createWebRepository } from '../../../db/repository';
import {
  type DiscoveredAiModel,
  fetchWebAiConfigPublic,
  fetchWebAiModels,
  type PublicWorkspaceAiConfig,
  saveWebAiConfig,
} from '../../../lib/aiClient';

export default function WebAiSettingsPage() {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [config, setConfig] = useState<PublicWorkspaceAiConfig | null>(null);
  const [baseUrl, setBaseUrl] = useState('https://openrouter.ai/api/v1');
  const [apiKey, setApiKey] = useState('');
  const [modelId, setModelId] = useState('google/gemini-2.5-flash');
  const [privacyMode, setPrivacyMode] = useState(true);
  const [isEnabled, setIsEnabled] = useState(true);
  const [models, setModels] = useState<DiscoveredAiModel[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    const repo = createWebRepository();
    const list = await repo.listWorkspaces();
    const wsId = list[0]?.id ?? null;
    setWorkspaceId(wsId);
    if (!wsId) return;
    const cfg = await fetchWebAiConfigPublic(wsId).catch(() => null);
    setConfig(cfg);
    if (cfg) {
      setBaseUrl(cfg.base_url);
      setModelId(cfg.model_id);
      setPrivacyMode(cfg.privacy_mode);
      setIsEnabled(cfg.is_enabled);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleFetchModels() {
    if (!workspaceId) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetchWebAiModels({
        workspaceId,
        baseUrl,
        apiKey: apiKey || undefined,
      });
      setModels(res.models);
      setStatusMessage(
        res.providerSupportsModelsEndpoint
          ? `Fetched ${res.models.length} models.`
          : 'Provider does not support GET /models. Enter model ID manually.',
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to fetch models.');
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!workspaceId) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const saved = await saveWebAiConfig({
        workspaceId,
        baseUrl,
        apiKey: apiKey || undefined,
        modelId,
        privacyMode,
        isEnabled,
      });
      setConfig(saved);
      setApiKey('');
      setStatusMessage(`Saved encrypted key ending in ${saved.api_key_last4}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save settings.');
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div>
            <p className="font-serif-accent text-lg text-[var(--accent-text)]">
              Your model, your rules.
            </p>
            <h1 className="text-lg font-bold">Custom AI Provider Settings</h1>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold"
          >
            Dashboard
          </Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-5 py-6">
        {errorMessage ? (
          <div className="rounded-[24px] border border-[var(--danger)] bg-[var(--surface)] p-3 text-sm text-[var(--danger)]">
            {errorMessage}
          </div>
        ) : null}
        {statusMessage ? (
          <div className="rounded-[24px] border border-[var(--positive)] bg-[var(--surface)] p-3 text-sm text-[var(--positive)]">
            {statusMessage}
          </div>
        ) : null}

        <form
          onSubmit={(e) => void handleSave(e)}
          className="flex flex-col gap-4 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] p-5"
        >
          <div className="flex flex-wrap gap-2">
            {WORKSPACE_AI_PROVIDER_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setBaseUrl(p.baseUrl);
                  setModelId(p.suggestedModel);
                }}
                className="min-h-[44px] cursor-pointer rounded-full border border-[var(--border-control)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold"
              >
                {p.label}
              </button>
            ))}
          </div>

          <label className="flex flex-col gap-1.5 text-sm">
            <span>OpenAI-Compatible Base URL</span>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span>
              API Key {config ? `(Stored ending in ****${config.api_key_last4})` : '(AES-256-GCM)'}
            </span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={config ? 'Leave blank to preserve saved key' : 'sk-...'}
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3"
            />
          </label>

          <button
            type="button"
            onClick={() => void handleFetchModels()}
            className="min-h-[44px] self-start cursor-pointer rounded-[16px] border border-[var(--border-control)] bg-[var(--surface-elevated)] px-4 text-sm font-semibold"
          >
            Fetch Models
          </button>

          {models.length > 0 ? (
            <select
              aria-label="Select fetched model"
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3 text-sm"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id}
                </option>
              ))}
            </select>
          ) : null}

          <label className="flex flex-col gap-1.5 text-sm">
            <span>Primary Model ID</span>
            <input
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="min-h-[44px] rounded-[16px] border border-[var(--border-control)] bg-[var(--bg)] px-3"
            />
          </label>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={privacyMode}
              onChange={(e) => setPrivacyMode(e.target.checked)}
            />
            <span>
              AI Privacy Mode (strips bank accounts, phones, emails, raw notes, and images)
            </span>
          </label>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={isEnabled}
              onChange={(e) => setIsEnabled(e.target.checked)}
            />
            <span>Enable Kira AI for Workspace</span>
          </label>

          <button
            type="submit"
            className="min-h-[44px] cursor-pointer rounded-[16px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
          >
            Save Configuration
          </button>
        </form>
      </main>
    </div>
  );
}
