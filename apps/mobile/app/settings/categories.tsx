import { canMergeCategories } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmptyStateCard } from '../../src/components/StateViews';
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
      <Text style={[styles.title, { color: tokens.textPrimary }]}>
        {isId ? 'Gabung kategori' : 'Merge categories'}
      </Text>
      <Text style={[styles.meta, { color: tokens.textSecondary }]}>
        {isId
          ? 'Semua transaksi, budget, aturan, dan tagihan dipindah ke kategori tujuan. Hanya owner.'
          : 'Every transaction, budget, rule, and bill moves to the target category. Owner only.'}
      </Text>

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
        <>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>
            {isId ? 'Kategori sumber' : 'Source category'}
          </Text>
          <View style={styles.chipRow}>
            {categories.map((category) => (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                onPress={() => setSourceId(category.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: sourceId === category.id ? tokens.accent : tokens.surface,
                    borderColor: sourceId === category.id ? tokens.accent : tokens.borderControl,
                    borderRadius: radii.chip,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.btnText,
                    { color: sourceId === category.id ? tokens.onAccent : tokens.textPrimary },
                  ]}
                >
                  {category.name}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.label, { color: tokens.textSecondary }]}>
            {isId ? 'Kategori tujuan' : 'Target category'}
          </Text>
          <View style={styles.chipRow}>
            {categories.map((category) => (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                onPress={() => setTargetId(category.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: targetId === category.id ? tokens.accent : tokens.surface,
                    borderColor: targetId === category.id ? tokens.accent : tokens.borderControl,
                    borderRadius: radii.chip,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.btnText,
                    { color: targetId === category.id ? tokens.onAccent : tokens.textPrimary },
                  ]}
                >
                  {category.name}
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => void handleMerge()}
            style={[
              styles.primaryBtn,
              { backgroundColor: tokens.accent, borderRadius: radii.control },
            ]}
          >
            <Text style={[styles.btnText, { color: tokens.onAccent }]}>
              {isId ? 'Gabung kategori' : 'Merge categories'}
            </Text>
          </Pressable>

          {status ? (
            <Text style={[styles.meta, { color: tokens.accentText }]}>{status}</Text>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '700' },
  meta: { fontSize: 12 },
  label: { fontSize: 13, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  primaryBtn: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: { fontSize: 13, fontWeight: '600' },
});
