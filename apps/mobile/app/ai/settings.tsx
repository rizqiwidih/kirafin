import { WORKSPACE_AI_PROVIDER_PRESETS } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { LoadingStateCard } from '../../src/components/StateViews';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  type DiscoveredAiModel,
  deleteWorkspaceAiConfig,
  fetchAiProviderModels,
  fetchWorkspaceAiConfigPublic,
  type PublicWorkspaceAiConfig,
  saveWorkspaceAiConfig,
} from '../../src/services/aiClient';
import { useSessionStore } from '../../src/stores';

export default function WorkspaceAiSettingsScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const isAdmin = activeRole === 'admin';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [existingConfig, setExistingConfig] = useState<PublicWorkspaceAiConfig | null>(null);

  const [baseUrl, setBaseUrl] = useState('https://openrouter.ai/api/v1');
  const [apiKey, setApiKey] = useState('');
  const [modelId, setModelId] = useState('google/gemini-2.5-flash');
  const [privacyMode, setPrivacyMode] = useState(true);
  const [isEnabled, setIsEnabled] = useState(true);

  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredAiModel[]>([]);
  const [modelSearch, setModelSearch] = useState('');
  const [supportsModelsEndpoint, setSupportsModelsEndpoint] = useState<boolean | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadConfig = useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const cfg = await fetchWorkspaceAiConfigPublic(activeWorkspaceId);
      setExistingConfig(cfg);
      if (cfg) {
        setBaseUrl(cfg.base_url);
        setModelId(cfg.model_id);
        setPrivacyMode(cfg.privacy_mode);
        setIsEnabled(cfg.is_enabled);
      }
    } catch {
      // Offline / unconfigured falls cleanly to editable defaults.
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const filteredModels = useMemo(() => {
    const query = modelSearch.trim().toLowerCase();
    if (!query) return discoveredModels.slice(0, 20);
    return discoveredModels.filter((m) => m.id.toLowerCase().includes(query)).slice(0, 20);
  }, [discoveredModels, modelSearch]);

  async function handleFetchModels() {
    if (!activeWorkspaceId || !isAdmin) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setFetchingModels(true);
    try {
      const res = await fetchAiProviderModels({
        workspaceId: activeWorkspaceId,
        baseUrl,
        apiKey: apiKey || undefined,
      });
      setSupportsModelsEndpoint(res.providerSupportsModelsEndpoint);
      setDiscoveredModels(res.models);
      if (!res.providerSupportsModelsEndpoint) {
        setStatusMessage(
          'Provider omitted GET /models (404/405). Type your primary model ID manually below.',
        );
      } else {
        setStatusMessage(`Fetched ${res.models.length} models from provider.`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to fetch models.');
    } finally {
      setFetchingModels(false);
    }
  }

  async function handleSaveConfig() {
    if (!activeWorkspaceId || !isAdmin) return;
    setErrorMessage(null);
    setStatusMessage(null);
    if (!baseUrl.trim() || !modelId.trim()) {
      setErrorMessage('Base URL and Primary Model ID are required.');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveWorkspaceAiConfig({
        workspaceId: activeWorkspaceId,
        baseUrl,
        apiKey: apiKey || undefined,
        modelId,
        privacyMode,
        isEnabled,
      });
      setExistingConfig(saved);
      setApiKey('');
      setStatusMessage(`Saved encrypted key ending in ${saved.api_key_last4}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not save AI configuration.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfig() {
    if (!activeWorkspaceId || !isAdmin) return;
    setErrorMessage(null);
    setStatusMessage(null);
    await deleteWorkspaceAiConfig(activeWorkspaceId);
    setExistingConfig(null);
    setApiKey('');
    setStatusMessage('Deleted workspace AI configuration.');
  }

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <LoadingStateCard label="Loading AI provider configuration..." />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.container}
    >
      {!isAdmin ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.warning },
          ]}
        >
          <Text style={[styles.bodyText, { color: tokens.warning }]}>
            Only the Workspace Admin can view or update encrypted AI provider credentials.
          </Text>
        </View>
      ) : null}

      {errorMessage ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.expense },
          ]}
        >
          <Text style={[styles.bodyText, { color: tokens.expense }]}>{errorMessage}</Text>
        </View>
      ) : null}

      {statusMessage ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.income },
          ]}
        >
          <Text style={[styles.bodyText, { color: tokens.income }]}>{statusMessage}</Text>
        </View>
      ) : null}

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Provider Presets</Text>
        <View style={styles.presetRow}>
          {WORKSPACE_AI_PROVIDER_PRESETS.map((preset) => (
            <Pressable
              key={preset.id}
              accessibilityRole="button"
              disabled={!isAdmin}
              onPress={() => {
                setBaseUrl(preset.baseUrl);
                setModelId(preset.suggestedModel);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor:
                    baseUrl === preset.baseUrl ? tokens.accent : tokens.surfaceElevated,
                  borderColor: baseUrl === preset.baseUrl ? tokens.accent : tokens.borderControl,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: baseUrl === preset.baseUrl ? tokens.onAccent : tokens.textPrimary },
                ]}
              >
                {preset.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: tokens.textSecondary }]}>
          OpenAI-Compatible Base URL
        </Text>
        <TextInput
          editable={isAdmin}
          value={baseUrl}
          onChangeText={setBaseUrl}
          autoCapitalize="none"
          placeholder="https://openrouter.ai/api/v1"
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.borderControl,
              color: tokens.textPrimary,
            },
          ]}
        />

        <Text style={[styles.label, { color: tokens.textSecondary }]}>
          API Key{' '}
          {existingConfig ? `(Stored: ****${existingConfig.api_key_last4})` : '(Encrypted at Rest)'}
        </Text>
        <TextInput
          editable={isAdmin}
          secureTextEntry
          value={apiKey}
          onChangeText={setApiKey}
          placeholder={existingConfig ? 'Leave blank to keep stored key' : 'sk-...'}
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.borderControl,
              color: tokens.textPrimary,
            },
          ]}
        />

        <Pressable
          accessibilityRole="button"
          disabled={!isAdmin || fetchingModels}
          onPress={() => void handleFetchModels()}
          style={[
            styles.secondaryBtn,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
          ]}
        >
          <Text style={[styles.chipText, { color: tokens.textPrimary }]}>
            {fetchingModels ? 'Fetching Models...' : 'Fetch Available Models'}
          </Text>
        </Pressable>

        {supportsModelsEndpoint && discoveredModels.length > 0 ? (
          <View style={styles.modelBox}>
            <TextInput
              value={modelSearch}
              onChangeText={setModelSearch}
              placeholder="Search fetched models..."
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.bg,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <View style={styles.presetRow}>
              {filteredModels.map((m) => {
                const selected = modelId === m.id;
                return (
                  <Pressable
                    key={m.id}
                    accessibilityRole="button"
                    onPress={() => setModelId(m.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? tokens.accent : tokens.bg,
                        borderColor: selected ? tokens.accent : tokens.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? tokens.onAccent : tokens.textPrimary },
                      ]}
                    >
                      {m.id}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <Text style={[styles.label, { color: tokens.textSecondary }]}>Primary Model ID</Text>
        <TextInput
          editable={isAdmin}
          value={modelId}
          onChangeText={setModelId}
          autoCapitalize="none"
          placeholder="google/gemini-2.5-flash"
          placeholderTextColor={tokens.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: tokens.bg,
              borderColor: tokens.borderControl,
              color: tokens.textPrimary,
            },
          ]}
        />

        <View style={styles.rowBetween}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>AI Privacy Mode</Text>
            <Text style={[styles.helper, { color: tokens.textMuted }]}>
              Strips bank numbers, emails, phone numbers, raw notes, and receipt images before
              outbound calls.
            </Text>
          </View>
          <Switch disabled={!isAdmin} value={privacyMode} onValueChange={setPrivacyMode} />
        </View>

        <View style={styles.rowBetween}>
          <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
            Enable Kira for Workspace
          </Text>
          <Switch disabled={!isAdmin} value={isEnabled} onValueChange={setIsEnabled} />
        </View>

        {isAdmin ? (
          <View style={styles.actionsRow}>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => void handleSaveConfig()}
              style={[styles.primaryBtn, { backgroundColor: tokens.accent, flex: 1 }]}
            >
              <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
                {saving ? 'Saving...' : 'Save Configuration'}
              </Text>
            </Pressable>
            {existingConfig ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void handleDeleteConfig()}
                style={[
                  styles.secondaryBtn,
                  { backgroundColor: tokens.surfaceElevated, borderColor: tokens.expense },
                ]}
              >
                <Text style={[styles.chipText, { color: tokens.expense }]}>Delete</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  bodyText: {
    fontSize: 14,
    fontWeight: '600',
  },
  helper: {
    fontSize: 12,
    lineHeight: 17,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  modelBox: {
    gap: spacing.xs,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TOUCH_TARGET_MIN_PX,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
});
