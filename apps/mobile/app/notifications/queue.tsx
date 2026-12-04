import { formatDateTimeLabel, formatMoney, translateCategoryLabel } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyStateCard, ErrorStateCard, LoadingStateCard } from '../../src/components/StateViews';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import {
  useCategoriesQuery,
  useInvalidateWorkspace,
  usePendingDraftsQuery,
  usePendingRawDraftsQuery,
  useWalletsQuery,
} from '../../src/hooks/useLedgerData';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

export default function NotificationDraftQueueScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const userId = useSessionStore((s) => s.user.id);
  const invalidate = useInvalidateWorkspace();

  const draftsQuery = usePendingDraftsQuery(activeWorkspaceId);
  const rawDraftsQuery = usePendingRawDraftsQuery(activeWorkspaceId);
  const walletsQuery = useWalletsQuery(activeWorkspaceId);
  const categoriesQuery = useCategoriesQuery(activeWorkspaceId);

  const drafts = draftsQuery.data ?? [];
  const rawDrafts = rawDraftsQuery.data ?? [];
  const wallets = walletsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];

  const [selectedWallets, setSelectedWallets] = useState<Record<string, string>>({});

  async function handleApprove(draftId: string, defaultWalletId: string | null) {
    if (!activeWorkspaceId) return;
    const targetWalletId = selectedWallets[draftId] ?? defaultWalletId ?? wallets[0]?.id;
    if (!targetWalletId) return;

    mobileRepository.approveNotificationDraft({
      draftId,
      walletId: targetWalletId,
      categoryId: null,
      createdBy: userId,
    });
    await invalidate(activeWorkspaceId);
  }

  async function handleDismiss(draftId: string) {
    if (!activeWorkspaceId) return;
    mobileRepository.dismissNotificationDraft(draftId);
    await invalidate(activeWorkspaceId);
  }

  async function handleDismissRaw(draftId: string) {
    if (!activeWorkspaceId) return;
    mobileRepository.dismissRawNotificationDraft(draftId);
    await invalidate(activeWorkspaceId);
  }

  if (draftsQuery.isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <LoadingStateCard
          label={isId ? 'Memuat antrean draf notifikasi...' : 'Loading notification drafts...'}
        />
      </View>
    );
  }

  if (draftsQuery.error) {
    return (
      <View style={[styles.container, { backgroundColor: tokens.bg }]}>
        <ErrorStateCard
          title={isId ? 'Gagal memuat antrean draf' : 'Unable to load draft queue'}
          cause={
            draftsQuery.error instanceof Error
              ? draftsQuery.error.message
              : 'Local database query failed.'
          }
          retryLabel={isId ? 'Coba Lagi' : 'Retry'}
          onRetry={() => void draftsQuery.refetch()}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.container}
    >
      {drafts.length === 0 && rawDrafts.length === 0 ? (
        <EmptyStateCard
          title={isId ? 'Belum ada draf notifikasi tertunda' : 'No pending notification drafts'}
          cause={
            isId
              ? 'Notifikasi bank atau e-wallet yang menunggu konfirmasi akan muncul di sini.'
              : 'Incoming bank or e-wallet notifications queued for confirmation appear here.'
          }
          actionLabel={isId ? 'Aturan Notifikasi' : 'Notification Rules'}
          onAction={() => router.push('/notifications/rules')}
        />
      ) : (
        drafts.map((draft) => {
          const chosenWalletId =
            selectedWallets[draft.id] ?? draft.matchedWalletId ?? wallets[0]?.id;
          const cat = categories.find((c) => c.id === draft.suggestedCategoryId);
          return (
            <View
              key={draft.id}
              style={[
                styles.card,
                { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
              ]}
            >
              <View style={styles.headerRow}>
                <Text style={[styles.merchant, { color: tokens.textPrimary }]}>
                  {draft.parsedMerchant || draft.rawTitle || draft.packageName}
                </Text>
                <Text style={[styles.amount, { color: tokens.textPrimary }]}>
                  {formatMoney(draft.parsedAmountMinor, 'IDR')}
                </Text>
              </View>
              <Text style={[styles.meta, { color: tokens.textSecondary }]}>
                {draft.parsedType === 'income'
                  ? isId
                    ? 'Masuk'
                    : 'Income'
                  : isId
                    ? 'Keluar'
                    : 'Expense'}{' '}
                · {formatDateTimeLabel(draft.receivedAt, locale)} · {draft.packageName}
                {cat
                  ? ` · ${isId ? 'Saran' : 'Suggested'}: ${translateCategoryLabel(cat.name, locale)}`
                  : ''}
              </Text>
              <Text numberOfLines={2} style={[styles.rawBody, { color: tokens.textMuted }]}>
                {draft.rawBody}
              </Text>

              {wallets.length > 0 ? (
                <View style={styles.walletRow}>
                  {wallets.map((w) => {
                    const active = w.id === chosenWalletId;
                    return (
                      <Pressable
                        key={w.id}
                        accessibilityRole="button"
                        onPress={() =>
                          setSelectedWallets((prev) => ({ ...prev, [draft.id]: w.id }))
                        }
                        style={[
                          styles.walletChip,
                          {
                            backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                            borderColor: active ? tokens.accent : tokens.borderControl,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.walletChipText,
                            { color: active ? tokens.onAccent : tokens.textPrimary },
                          ]}
                        >
                          {w.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.actionsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleDismiss(draft.id)}
                  style={[
                    styles.actionBtn,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
                  ]}
                >
                  <Text style={[styles.actionBtnText, { color: tokens.textPrimary }]}>
                    {isId ? 'Abaikan' : 'Dismiss'}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleApprove(draft.id, draft.matchedWalletId)}
                  style={[
                    styles.actionBtn,
                    { backgroundColor: tokens.accent, borderColor: tokens.accent },
                  ]}
                >
                  <Text style={[styles.actionBtnText, { color: tokens.onAccent }]}>
                    {isId ? 'Konfirmasi & Simpan' : 'Confirm & Save'}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}

      {rawDrafts.map((draft) => (
        <View
          key={draft.id}
          style={[
            styles.card,
            { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle },
          ]}
        >
          <View style={styles.headerRow}>
            <Text style={[styles.merchant, { color: tokens.textPrimary }]}>
              {draft.title || draft.appLabel || draft.packageName}
            </Text>
            <Text style={[styles.meta, { color: tokens.textMuted }]}>
              {isId ? 'Mentah' : 'Raw'}
            </Text>
          </View>
          <Text style={[styles.meta, { color: tokens.textSecondary }]}>
            {draft.appLabel || draft.packageName} · {formatDateTimeLabel(draft.receivedAt, locale)}
          </Text>
          <Text numberOfLines={3} style={[styles.rawBody, { color: tokens.textMuted }]}>
            {draft.body}
          </Text>
          <View style={styles.actionsRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleDismissRaw(draft.id)}
              style={[
                styles.actionBtn,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.borderControl },
              ]}
            >
              <Text style={[styles.actionBtnText, { color: tokens.textPrimary }]}>
                {isId ? 'Abaikan' : 'Dismiss'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/quick-add/keypad')}
              style={[
                styles.actionBtn,
                { backgroundColor: tokens.accent, borderColor: tokens.accent },
              ]}
            >
              <Text style={[styles.actionBtnText, { color: tokens.onAccent }]}>
                {isId ? 'Catat manual' : 'Log manually'}
              </Text>
            </Pressable>
          </View>
        </View>
      ))}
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
    gap: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  merchant: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  amount: {
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  meta: {
    fontSize: 12,
  },
  rawBody: {
    fontSize: 12,
    lineHeight: 17,
  },
  walletRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  walletChip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.full,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  walletChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  actionBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
