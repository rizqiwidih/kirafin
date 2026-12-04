import { canMergeCategories } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
import { ScreenHeader, SectionHeader } from '../../src/components/v2/Headers';
import { mobileRepository } from '../../src/db/repository';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { getMobileSupabase } from '../../src/services/supabase';
import { usePreferencesStore, useSessionStore } from '../../src/stores';
import { canManageWorkspace } from '../../src/workspace/permissions';

export default function CategoryMergeScreen() {
  const { tokens } = useAppTheme();
  const activeWorkspaceId = useSessionStore((s) => s.activeWorkspaceId);
  const activeRole = useSessionStore((s) => s.activeRole);
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const isId = locale === 'id';

  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  const categories = activeWorkspaceId
    ? mobileRepository.listCategories(activeWorkspaceId).filter((category) => !category.deletedAt)
    : [];

  async function handleMerge() {
    if (!activeWorkspaceId || !canManageWorkspace(activeRole)) return;
    if (!canMergeCategories(sourceId, targetId)) {
      setStatus(isId ? 'Pilih dua kategori berbeda.' : 'Choose two different categories.');
      return;
    }
    const client = getMobileSupabase();
    if (!client) {
      setStatus(isId ? 'Cloud tidak dikonfigurasi.' : 'Cloud is not configured.');
      return;
    }
    const { error } = await client.rpc('merge_categories', {
      source_id: sourceId,
      target_id: targetId,
    });
    if (error) {
      setStatus(error.message);
      return;
    }
    setSourceId('');
    setTargetId('');
    setStatus(isId ? 'Kategori digabung.' : 'Categories merged.');
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <ScreenHeader
        title={isId ? 'Gabung kategori' : 'Merge categories'}
        subtitle={
          isId
            ? 'Semua transaksi, budget, aturan, dan tagihan dipindah ke kategori tujuan. Hanya owner.'
            : 'Every transaction, budget, rule, and bill moves to the target category. Owner only.'
        }
      />

      {!canManageWorkspace(activeRole) ? (
        <EmptyStateCard
          title={isId ? 'Hanya owner' : 'Owner only'}
          cause={
            isId ? 'Minta owner workspace melakukan merge.' : 'Ask the workspace owner to merge.'
          }
        />
      ) : categories.length === 0 ? (
        <EmptyStateCard
          title={isId ? 'Belum ada kategori' : 'No categories yet'}
          cause={isId ? 'Buat kategori dulu.' : 'Create categories first.'}
        />
      ) : (
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.borderSubtle,
              borderRadius: radii.card,
              padding: spacing.md,
            },
          ]}
        >
          <View style={styles.fieldGroup}>
            <SectionHeader title={isId ? 'Kategori sumber' : 'Source category'} />
            <View style={styles.chipRow}>
              {categories.map((category) => {
                const active = sourceId === category.id;
                return (
                  <Pressable
                    key={category.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setSourceId(category.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                        borderColor: active ? tokens.accent : tokens.borderControl,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.btnText,
                        { color: active ? tokens.onAccent : tokens.textPrimary },
                      ]}
                    >
                      {category.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <SectionHeader title={isId ? 'Kategori tujuan' : 'Target category'} />
            <View style={styles.chipRow}>
              {categories.map((category) => {
                const active = targetId === category.id;
                return (
                  <Pressable
                    key={category.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setTargetId(category.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                        borderColor: active ? tokens.accent : tokens.borderControl,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.btnText,
                        { color: active ? tokens.onAccent : tokens.textPrimary },
                      ]}
                    >
                      {category.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => void handleMerge()}
            style={[
              styles.primaryBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.pill },
            ]}
          >
            <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
              {isId ? 'Gabung kategori' : 'Merge categories'}
            </Text>
          </Pressable>

          {status ? (
            <Text style={[styles.status, { color: tokens.accentText }]}>{status}</Text>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  card: { borderWidth: 1, gap: spacing.md },
  fieldGroup: { gap: spacing.xs },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  btnText: { fontSize: 13, fontWeight: '600' },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  status: { fontSize: 12, textAlign: 'center' },
});
