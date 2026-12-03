import {
  formatDynamicCopy,
  type Locale,
  type LocaleMode,
  STATIC_UI_LABELS,
  type TonePersona,
} from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { usePreferencesStore } from '../../src/stores';

const TONE_OPTIONS: ReadonlyArray<{ id: TonePersona; labelEn: string; labelId: string }> = [
  { id: 'silly', labelEn: 'Silly', labelId: 'Konyol' },
  { id: 'professional', labelEn: 'Professional', labelId: 'Profesional' },
  { id: 'formal_brief', labelEn: 'Brief Formal', labelId: 'Singkat Formal' },
  { id: 'casual_friendly', labelEn: 'Casual Friendly', labelId: 'Santai Akrab' },
  { id: 'toxic', labelEn: 'Toxic Roast', labelId: 'Toxic' },
];

function detectDeviceLocale(): Locale {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
    return tag.startsWith('id') ? 'id' : 'en';
  } catch {
    return 'id';
  }
}

export default function LanguageAndToneScreen() {
  const { tokens } = useAppTheme();
  const localeMode = usePreferencesStore((s) => s.localeMode);
  const resolvedLocale = usePreferencesStore((s) => s.resolvedLocale);
  const tonePersona = usePreferencesStore((s) => s.tonePersona);
  const setLocaleMode = usePreferencesStore((s) => s.setLocaleMode);
  const setTonePersona = usePreferencesStore((s) => s.setTonePersona);

  function handleSelectLocaleMode(nextMode: LocaleMode) {
    const resolved: Locale = nextMode === 'system' ? detectDeviceLocale() : nextMode;
    setLocaleMode(nextMode, resolved);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.container}
    >
      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          {STATIC_UI_LABELS[resolvedLocale].languageAndTone}
        </Text>
        <View style={styles.chipRow}>
          {(['system', 'id', 'en'] as const).map((modeOption) => {
            const active = localeMode === modeOption;
            return (
              <Pressable
                key={modeOption}
                accessibilityRole="button"
                onPress={() => handleSelectLocaleMode(modeOption)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                    borderColor: active ? tokens.accent : tokens.borderControl,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? tokens.onAccent : tokens.textPrimary },
                  ]}
                >
                  {modeOption === 'system'
                    ? `System (${detectDeviceLocale().toUpperCase()})`
                    : modeOption === 'id'
                      ? 'Bahasa Indonesia (ID)'
                      : 'English (EN)'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View
        style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.borderSubtle }]}
      >
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Kira Tone Persona</Text>
        <View style={styles.chipRow}>
          {TONE_OPTIONS.map((item) => {
            const active = tonePersona === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => setTonePersona(item.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                    borderColor: active ? tokens.accent : tokens.borderControl,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? tokens.onAccent : tokens.textPrimary },
                  ]}
                >
                  {resolvedLocale === 'id' ? item.labelId : item.labelEn}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.accent }]}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Live Preview</Text>
        <Text style={[styles.previewText, { color: tokens.income }]}>
          {formatDynamicCopy('safe_to_spend_on_track', {
            locale: resolvedLocale,
            tone: tonePersona,
            params: { amount: 'Rp85.000' },
          })}
        </Text>
        <Text style={[styles.previewText, { color: tokens.warning }]}>
          {formatDynamicCopy('budget_warning_80', {
            locale: resolvedLocale,
            tone: tonePersona,
            params: {
              category: resolvedLocale === 'id' ? 'Kopi & Jajan' : 'Food & Drink',
              pct: 85,
            },
          })}
        </Text>
        <Text style={[styles.previewText, { color: tokens.textSecondary }]}>
          {formatDynamicCopy('error_ai_offline', {
            locale: resolvedLocale,
            tone: tonePersona,
          })}
        </Text>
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
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  previewText: {
    fontSize: 14,
    lineHeight: 20,
  },
});
