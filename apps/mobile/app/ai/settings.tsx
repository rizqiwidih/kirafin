import { STATIC_UI_LABELS, WORKSPACE_AI_PROVIDER_PRESETS } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LoadingStateCard } from '../../src/components/StateViews';
import { ScreenHeader } from '../../src/components/v2/Headers';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  type DiscoveredAiModel,
  deleteWorkspaceAiConfig,
  fetchAiProviderModels,
  fetchWorkspaceAiConfigPublic,
  type PublicWorkspaceAiConfig,
  saveWorkspaceAiConfig,
} from '../../src/services/aiClient';
import { ensureCloudWorkspaceProvisioned } from '../../src/services/syncEngine';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

export default function WorkspaceAiSettingsScreen() {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';

  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);
  const isAdmin = activeRole === 'owner';
  const isSignedIn = userId !== 'offline-local-user';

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
      if (isSignedIn) {
        await ensureCloudWorkspaceProvisioned(activeWorkspaceId);
      }
      const cfg = await fetchWorkspaceAiConfigPublic(activeWorkspaceId);
      setExistingConfig(cfg);
      if (cfg) {
        setBaseUrl(cfg.base_url);
        setModelId(cfg.model_id);
        setPrivacyMode(cfg.privacy_mode);
        setIsEnabled(cfg.is_enabled);
      }
    } catch {
      // Offline or unconfigured workspace falls cleanly to editable defaults.
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, isSignedIn]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const filteredModels = useMemo(() => {
    const query = modelSearch.trim().toLowerCase();
    if (!query) return discoveredModels.slice(0, 20);
    return discoveredModels.filter((m) => m.id.toLowerCase().includes(query)).slice(0, 20);
  }, [discoveredModels, modelSearch]);

  function formatFriendlyAiError(err: unknown, fallbackId: string, fallbackEn: string): string {
    const raw = err instanceof Error ? err.message : '';
    const lower = raw.toLowerCase();
    if (lower.includes('ai_key_encryption_secret')) {
      return isId
        ? 'Kunci enkripsi server AI (AI_KEY_ENCRYPTION_SECRET) belum diatur pada Edge Function Supabase.'
        : 'Server encryption secret (AI_KEY_ENCRYPTION_SECRET) is not configured on Supabase Edge Functions.';
    }
    if (lower.includes('only workspace admins') || lower.includes('forbidden')) {
      return isId
        ? 'Keanggotaan Admin workspace cloud sedang disinkronkan. Ketuk Coba Lagi atau periksa Akun Cloud.'
        : 'Cloud workspace admin membership is syncing. Retry or verify your Cloud Account.';
    }
    if (lower.includes('sign in') || lower.includes('session token')) {
      return isId
        ? 'Masuk Akun Cloud terlebih dahulu untuk memakai dan menyimpan pengaturan AI Kira.'
        : 'Sign in to your Cloud Account first to save and run Kira AI.';
    }
    return raw || (isId ? fallbackId : fallbackEn);
  }

  async function handleFetchModels() {
    if (!activeWorkspaceId || !isAdmin) return;
    setErrorMessage(null);
    setStatusMessage(null);
    if (!isSignedIn) {
      setErrorMessage(
        isId
          ? 'Masuk Akun Cloud terlebih dahulu di Pengaturan untuk memuat daftar model.'
          : 'Sign in to your Cloud Account first to fetch models.',
      );
      return;
    }
    setFetchingModels(true);
    try {
      await ensureCloudWorkspaceProvisioned(activeWorkspaceId);
      const res = await fetchAiProviderModels({
        workspaceId: activeWorkspaceId,
        baseUrl,
        apiKey: apiKey || undefined,
      });
      setSupportsModelsEndpoint(res.providerSupportsModelsEndpoint);
      setDiscoveredModels(res.models);
      if (!res.providerSupportsModelsEndpoint) {
        setStatusMessage(
          isId
            ? 'Penyedia tidak menyediakan endpoint /models. Ketik ID model utama secara manual di bawah.'
            : 'Provider omitted GET /models. Type your primary model ID manually below.',
        );
      } else {
        setStatusMessage(
          isId
            ? `Berhasil memuat ${res.models.length} model dari penyedia.`
            : `Fetched ${res.models.length} models from provider.`,
        );
      }
    } catch (err) {
      setErrorMessage(
        formatFriendlyAiError(err, 'Gagal memuat daftar model.', 'Unable to fetch models.'),
      );
    } finally {
      setFetchingModels(false);
    }
  }

  async function handleSaveConfig() {
    if (!activeWorkspaceId || !isAdmin) return;
    setErrorMessage(null);
    setStatusMessage(null);
    if (!isSignedIn) {
      setErrorMessage(
        isId
          ? 'Masuk Akun Cloud terlebih dahulu agar API key dapat dienkripsi aman di server.'
          : 'Sign in to your Cloud Account first so your API key is encrypted on the server.',
      );
      return;
    }
    if (!baseUrl.trim() || !modelId.trim()) {
      setErrorMessage(
        isId
          ? 'Base URL dan ID Model Utama wajib diisi.'
          : 'Base URL and Primary Model ID are required.',
      );
      return;
    }
    setSaving(true);
    try {
      await ensureCloudWorkspaceProvisioned(activeWorkspaceId);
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
      setStatusMessage(
        isId
          ? `Konfigurasi tersimpan terenkripsi (akhiran kunci ****${saved.api_key_last4}).`
          : `Saved encrypted key ending in ${saved.api_key_last4}.`,
      );
    } catch (err) {
      setErrorMessage(
        formatFriendlyAiError(
          err,
          'Gagal menyimpan konfigurasi AI.',
          'Could not save AI configuration.',
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfig() {
    if (!activeWorkspaceId || !isAdmin) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await ensureCloudWorkspaceProvisioned(activeWorkspaceId);
      await deleteWorkspaceAiConfig(activeWorkspaceId);
      setExistingConfig(null);
      setApiKey('');
      setStatusMessage(
        isId ? 'Konfigurasi AI workspace dihapus.' : 'Deleted workspace AI configuration.',
      );
    } catch (err) {
      setErrorMessage(
        formatFriendlyAiError(
          err,
          'Gagal menghapus konfigurasi AI.',
          'Could not delete AI configuration.',
        ),
      );
    }
  }

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <LoadingStateCard
          label={
            isId ? 'Memuat konfigurasi penyedia AI...' : 'Loading AI provider configuration...'
          }
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={[
        styles.container,
        { paddingBottom: Math.max(spacing.xxl, insets.bottom + 36) },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeader
        title={isId ? 'Pengaturan AI Kira' : 'Kira AI Settings'}
        subtitle={
          isId ? 'Penyedia, privasi, dan model bahasa' : 'Provider, privacy, and language model'
        }
      />

      {!isSignedIn ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.accent },
          ]}
        >
          <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
            {isId
              ? 'Masuk Akun Cloud terlebih dahulu agar konfigurasi & API key AI Anda tersimpan aman terenkripsi.'
              : 'Sign in to your Cloud Account first to store and encrypt your AI provider key.'}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(auth)/login')}
            style={[styles.primaryBtn, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
              {isId ? 'Masuk Akun Cloud' : 'Sign In Cloud Account'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {!isAdmin ? (
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.warning },
          ]}
        >
          <Text style={[styles.bodyText, { color: tokens.warning }]}>
            {isId
              ? 'Hanya Admin Workspace yang dapat melihat atau memperbarui kunci penyedia AI.'
              : 'Only the Workspace Admin can view or update encrypted AI provider credentials.'}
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
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          {isId ? 'Pilihan Penyedia AI' : 'Provider Presets'}
        </Text>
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
          {isId ? 'Base URL Kompatibel OpenAI' : 'OpenAI-Compatible Base URL'}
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
          {isId ? 'API Key' : 'API Key'}{' '}
          {existingConfig
            ? isId
              ? `(Tersimpan: ****${existingConfig.api_key_last4})`
              : `(Stored: ****${existingConfig.api_key_last4})`
            : isId
              ? '(Terenkripsi di Server)'
              : '(Encrypted at Rest)'}
        </Text>
        <TextInput
          editable={isAdmin}
          secureTextEntry
          value={apiKey}
          onChangeText={setApiKey}
          placeholder={
            existingConfig
              ? isId
                ? 'Kosongkan untuk tetap memakai kunci tersimpan'
                : 'Leave blank to keep stored key'
              : 'sk-...'
          }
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
            {fetchingModels
              ? isId
                ? 'Memuat Model...'
                : 'Fetching Models...'
              : STATIC_UI_LABELS[locale].fetchModels}
          </Text>
        </Pressable>

        {supportsModelsEndpoint && discoveredModels.length > 0 ? (
          <View style={styles.modelBox}>
            <TextInput
              value={modelSearch}
              onChangeText={setModelSearch}
              placeholder={isId ? 'Cari model tersedia...' : 'Search fetched models...'}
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

        <Text style={[styles.label, { color: tokens.textSecondary }]}>
          {isId ? 'ID Model Utama' : 'Primary Model ID'}
        </Text>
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
            <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
              {STATIC_UI_LABELS[locale].aiPrivacyMode}
            </Text>
            <Text style={[styles.helper, { color: tokens.textMuted }]}>
              {isId
                ? 'Menyensor nomor rekening, email, nomor HP, catatan mentah, dan foto struk sebelum dikirim ke AI.'
                : 'Strips bank numbers, emails, phone numbers, raw notes, and receipt images before outbound calls.'}
            </Text>
          </View>
          <Switch disabled={!isAdmin} value={privacyMode} onValueChange={setPrivacyMode} />
        </View>

        <View style={styles.rowBetween}>
          <Text style={[styles.bodyText, { color: tokens.textPrimary }]}>
            {isId ? 'Aktifkan Kira untuk Workspace' : 'Enable Kira for Workspace'}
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
                {saving
                  ? isId
                    ? 'Menyimpan...'
                    : 'Saving...'
                  : STATIC_UI_LABELS[locale].saveConfiguration}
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
                <Text style={[styles.chipText, { color: tokens.expense }]}>
                  {isId ? 'Hapus' : 'Delete'}
                </Text>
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
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: 'Sora_700Bold',
  },
  label: {
    fontSize: 12,
    fontFamily: 'Sora_600SemiBold',
    marginTop: 4,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: 'Sora_600SemiBold',
  },
  helper: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: 'Sora_400Regular',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
    fontFamily: 'Sora_600SemiBold',
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.control,
    paddingHorizontal: 12,
    fontSize: 14,
    fontFamily: 'Sora_400Regular',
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
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    fontSize: 14,
    fontFamily: 'Sora_700Bold',
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
});
