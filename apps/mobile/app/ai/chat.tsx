import {
  type AiDraftTransaction,
  calculateDailySafeToSpend,
  extractChatDraftBlock,
  formatDynamicCopy,
  formatMoney,
  getPaydayCycleBounds,
  STATIC_UI_LABELS,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useBudgetsQuery,
  useCategoriesQuery,
  useInvalidateWorkspace,
  useTransactionsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import {
  fetchWorkspaceAiConfigPublic,
  invokeKiraAiProxy,
  type PublicWorkspaceAiConfig,
} from '../../src/services/aiClient';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

interface ChatTurn {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly content: string;
  readonly draft?: AiDraftTransaction | null;
}

export default function KiraChatScreen() {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const workspaces = useSessionStore((s) => s.workspaces);
  const activeRole = useSessionStore((s) => s.activeRole);
  const userId = useSessionStore((s) => s.user.id);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';
  const tone = usePreferencesStore((s) => s.tonePersona);
  const invalidate = useInvalidateWorkspace();

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const cycleBounds = getPaydayCycleBounds({
    referenceIsoUtc: new Date().toISOString(),
    paydayDay: activeWs?.paydayDay ?? 1,
  });

  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);
  const transactionsQuery = useTransactionsQuery(activeWorkspaceId);
  const budgetsQuery = useBudgetsQuery(activeWorkspaceId, cycleBounds.cycleKey);

  const wallets = walletsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const transactions = transactionsQuery.data ?? [];
  const budgets = budgetsQuery.data ?? [];

  const [checkingConfig, setCheckingConfig] = useState(true);
  const [config, setConfig] = useState<PublicWorkspaceAiConfig | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!activeWorkspaceId) {
      setCheckingConfig(false);
      return;
    }
    setCheckingConfig(true);
    void fetchWorkspaceAiConfigPublic(activeWorkspaceId)
      .then(setConfig)
      .catch(() => setConfig(null))
      .finally(() => setCheckingConfig(false));
  }, [activeWorkspaceId]);

  const cycleSpentMinor = transactions
    .filter(
      (tx) =>
        tx.type === 'expense' &&
        tx.occurredAt.slice(0, 10) >= cycleBounds.startDate &&
        tx.occurredAt.slice(0, 10) <= cycleBounds.endDate,
    )
    .reduce((sum, tx) => sum + tx.baseAmountMinor, 0);

  const totalBudgetMinor = budgets.reduce((sum, b) => sum + b.limitMinor, 0);
  const safeToSpend = calculateDailySafeToSpend({
    cycleBudgetMinor: totalBudgetMinor,
    cycleSpentMinor,
    upcomingUnpaidBillsMinor: 0,
    daysRemaining: cycleBounds.daysRemaining,
  });

  async function handleSendMessage(presetPrompt?: string) {
    const content = (presetPrompt ?? inputText).trim();
    if (!content || !activeWorkspaceId) return;

    setErrorBanner(null);
    setSavedNotice(null);
    if (!presetPrompt) {
      setInputText('');
    }

    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', content };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setSending(true);

    try {
      const response = await invokeKiraAiProxy({
        workspaceId: activeWorkspaceId,
        task: 'chat',
        locale,
        tone,
        privacyMode: config?.privacy_mode ?? true,
        messages: nextTurns.map((t) => ({ role: t.role, content: t.content })),
        contextSnapshot: {
          currency: activeWs?.baseCurrency ?? 'IDR',
          cycle_label: `${cycleBounds.startDate} to ${cycleBounds.endDate}`,
          days_remaining: cycleBounds.daysRemaining,
          safe_to_spend_daily_minor: safeToSpend.dailySafeMinor,
          cycle_spent_minor: cycleSpentMinor,
          cycle_budget_minor: totalBudgetMinor,
          wallets: wallets.map((w) => ({
            id: w.id,
            name: w.name,
            type: w.type,
            balance_minor: w.cachedBalanceMinor,
          })),
          categories: categories.map((c) => c.name),
        },
      });

      const replyText = response.reply ?? '';
      const draft = extractChatDraftBlock(replyText);
      setTurns((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content:
            replyText ||
            (isId ? 'Model tidak mengembalikan jawaban.' : 'No response returned by model.'),
          draft,
        },
      ]);
    } catch {
      setErrorBanner(formatDynamicCopy('error_ai_offline', { locale, tone }));
    } finally {
      setSending(false);
    }
  }

  async function handleConfirmDraft(draft: AiDraftTransaction) {
    if (!activeWorkspaceId || wallets.length === 0) return;
    const matchedWallet =
      wallets.find((w) =>
        draft.wallet_name ? w.name.toLowerCase().includes(draft.wallet_name.toLowerCase()) : false,
      ) ?? wallets[0];
    if (!matchedWallet) return;

    const matchedCat = categories.find((c) =>
      draft.category_name || draft.suggested_category
        ? c.name
            .toLowerCase()
            .includes((draft.category_name ?? draft.suggested_category ?? '').toLowerCase())
        : false,
    );

    mobileRepository.recordTransactionWithOutbox({
      workspaceId: activeWorkspaceId,
      walletId: matchedWallet.id,
      categoryId: matchedCat?.id ?? null,
      type: draft.type,
      amountMinor: draft.amount_minor,
      feeMinor: draft.fee_minor,
      merchantName: draft.merchant_name ?? (isId ? 'Draft Kira' : 'Kira Draft'),
      note: draft.note ?? (isId ? 'Dikonfirmasi dari Kira Chat' : 'Confirmed from Kira Chat'),
      source: 'voice_ai',
      createdBy: userId,
    });
    setSavedNotice(
      isId
        ? `Tersimpan ${formatMoney(draft.amount_minor, draft.currency_code)} ke ${matchedWallet.name}.`
        : `Saved ${formatMoney(draft.amount_minor, draft.currency_code)} to ${matchedWallet.name}.`,
    );
    await invalidate(activeWorkspaceId);
  }

  if (checkingConfig) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <LoadingStateCard
          label={isId ? 'Memeriksa status AI workspace...' : 'Checking workspace AI status...'}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={[
        styles.container,
        { paddingBottom: Math.max(spacing.xxl, insets.bottom + 28) },
      ]}
    >
      <View
        style={[
          styles.badgeRow,
          { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
        ]}
      >
        <Text style={[styles.badgeText, { color: tokens.textPrimary }]}>
          {locale.toUpperCase()} | {tone}
        </Text>
        <Text style={[styles.badgeText, { color: tokens.accentText }]}>
          {(config?.privacy_mode ?? true)
            ? isId
              ? 'Mode Privasi AKTIF'
              : 'Privacy Mode ON'
            : isId
              ? 'Mode Privasi NONAKTIF'
              : 'Privacy Mode OFF'}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/settings/language-tone')}
          style={[styles.smallBtn, { borderColor: tokens.borderControl }]}
        >
          <Text style={[styles.badgeText, { color: tokens.textSecondary }]}>
            {isId ? 'Gaya' : 'Tone'}
          </Text>
        </Pressable>
      </View>

      {!config?.is_enabled ? (
        <EmptyStateCard
          title={isId ? 'Kira AI belum dikonfigurasi' : 'Kira AI is not configured'}
          cause={
            isId
              ? 'Admin Workspace perlu menghubungkan Base URL, API key terenkripsi, dan model AI terlebih dahulu.'
              : 'Workspace Admin must connect an OpenAI-compatible Base URL, encrypted API key, and primary model.'
          }
          actionLabel={
            activeRole === 'admin' ? (isId ? 'Atur Penyedia AI' : 'Configure Provider') : undefined
          }
          onAction={activeRole === 'admin' ? () => router.push('/ai/settings') : undefined}
        />
      ) : (
        <>
          <View style={styles.starterRow}>
            {[
              locale === 'id' ? 'Analisis pengeluaran siklus ini' : 'Analyze this budget cycle',
              locale === 'id' ? 'Catat kopi Rp28.000' : 'Log coffee Rp28.000',
              locale === 'id' ? 'Berapa jatah aman hari ini?' : 'How much is safe to spend today?',
            ].map((chip) => (
              <Pressable
                key={chip}
                accessibilityRole="button"
                onPress={() => void handleSendMessage(chip)}
                style={[
                  styles.starterChip,
                  { backgroundColor: tokens.surface, borderColor: tokens.borderControl },
                ]}
              >
                <Text style={[styles.badgeText, { color: tokens.textPrimary }]}>{chip}</Text>
              </Pressable>
            ))}
          </View>

          {errorBanner ? (
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.expense },
              ]}
            >
              <Text style={[styles.bodyText, { color: tokens.expense }]}>{errorBanner}</Text>
            </View>
          ) : null}

          {savedNotice ? (
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.income },
              ]}
            >
              <Text style={[styles.bodyText, { color: tokens.income }]}>{savedNotice}</Text>
            </View>
          ) : null}

          {turns.map((turn) => (
            <View
              key={turn.id}
              style={[
                styles.bubble,
                {
                  alignSelf: turn.role === 'user' ? 'flex-end' : 'flex-start',
                  backgroundColor: turn.role === 'user' ? tokens.accent : tokens.surface,
                  borderColor: tokens.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  styles.bodyText,
                  { color: turn.role === 'user' ? tokens.onAccent : tokens.textPrimary },
                ]}
              >
                {turn.content}
              </Text>
              {turn.draft ? (
                <View
                  style={[
                    styles.draftCard,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.accent },
                  ]}
                >
                  <Text style={[styles.draftAmount, { color: tokens.accent }]}>
                    {formatMoney(turn.draft.amount_minor, turn.draft.currency_code)}
                  </Text>
                  <Text style={[styles.badgeText, { color: tokens.textSecondary }]}>
                    {turn.draft.type} | {turn.draft.merchant_name ?? 'Draft Transaction'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      if (turn.draft) void handleConfirmDraft(turn.draft);
                    }}
                    style={[styles.confirmBtn, { backgroundColor: tokens.accent }]}
                  >
                    <Text style={[styles.badgeText, { color: tokens.onAccent }]}>
                      {isId ? 'Konfirmasi & Simpan' : 'Confirm & Save'}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ))}

          <View style={styles.inputBar}>
            <TextInput
              value={inputText}
              onChangeText={setInputText}
              placeholder={STATIC_UI_LABELS[locale].askKira}
              placeholderTextColor={tokens.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.surface,
                  borderColor: tokens.borderControl,
                  color: tokens.textPrimary,
                },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              disabled={sending}
              onPress={() => void handleSendMessage()}
              style={[styles.sendBtn, { backgroundColor: tokens.accent }]}
            >
              <Text style={[styles.badgeText, { color: tokens.onAccent }]}>
                {sending ? '...' : isId ? 'Kirim' : 'Send'}
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: spacing.md,
    gap: spacing.md,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  smallBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  starterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  starterChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  card: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  bubble: {
    maxWidth: '88%',
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  draftCard: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: 6,
  },
  draftAmount: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  confirmBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  inputBar: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  sendBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderRadius: radii.md,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
