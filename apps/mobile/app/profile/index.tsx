import { type AvatarStyle, avatarFrom } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScreenHeader, SectionHeader } from '../../src/components/v2/Headers';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { getMobileSupabase } from '../../src/services/supabase';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

const STYLES: readonly AvatarStyle[] = ['animal', 'food', 'object'];

export default function ProfileScreen() {
  const { tokens } = useAppTheme();
  const user = useSessionStore((s) => s.user);
  const nickname = usePreferencesStore((s) => s.nickname);

  const backgroundOptions = [
    tokens.gradientStart,
    tokens.accent,
    tokens.accentText,
    tokens.gradientMid,
    tokens.income,
    tokens.warning,
    tokens.expense,
    tokens.gradientEnd,
  ] as const;

  const [style, setStyle] = useState<AvatarStyle>('animal');
  const [seed, setSeed] = useState(user.id);
  const [bg, setBg] = useState<string>(backgroundOptions[0]);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const client = getMobileSupabase();
    if (!client) return;
    void client
      .from('user_profiles')
      .select('avatar_style, avatar_seed, avatar_bg')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        const profile = data as {
          avatar_style?: string;
          avatar_seed?: string;
          avatar_bg?: string;
        };
        if (profile.avatar_style && STYLES.includes(profile.avatar_style as AvatarStyle)) {
          setStyle(profile.avatar_style as AvatarStyle);
        }
        if (profile.avatar_seed) setSeed(profile.avatar_seed);
        if (profile.avatar_bg) setBg(profile.avatar_bg);
      });
  }, [user.id]);

  const avatar = avatarFrom(seed, style, bg);

  async function handleSave() {
    const client = getMobileSupabase();
    if (!client) {
      setStatus('Cloud is not configured.');
      return;
    }
    const { error } = await client.from('user_profiles').upsert({
      id: user.id,
      display_name: nickname || user.displayName || 'Kirafin user',
      avatar_style: style,
      avatar_seed: seed,
      avatar_bg: bg,
    });
    setStatus(error ? error.message : 'Profile saved.');
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <ScreenHeader title="Profile & avatar" />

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
        <View style={[styles.avatar, { backgroundColor: avatar.color, borderRadius: radii.full }]}>
          <Text style={styles.emoji}>{avatar.emoji}</Text>
        </View>

        <View style={styles.fieldGroup}>
          <SectionHeader title="Style" />
          <View style={styles.row}>
            {STYLES.map((option) => {
              const active = style === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setStyle(option)}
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
                    {option}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>Seed</Text>
          <TextInput
            value={seed}
            onChangeText={setSeed}
            autoCapitalize="none"
            placeholder="your name"
            placeholderTextColor={tokens.textMuted}
            style={[
              styles.input,
              {
                color: tokens.textPrimary,
                borderColor: tokens.borderControl,
                borderRadius: radii.control,
              },
            ]}
          />
        </View>

        <View style={styles.fieldGroup}>
          <SectionHeader title="Background" />
          <View style={styles.row}>
            {backgroundOptions.map((color) => {
              const active = bg === color;
              return (
                <Pressable
                  key={color}
                  accessibilityRole="button"
                  accessibilityLabel={`Background ${color}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => setBg(color)}
                  style={[
                    styles.swatch,
                    {
                      backgroundColor: color,
                      borderColor: active ? tokens.accent : tokens.borderSubtle,
                      borderRadius: radii.full,
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => void handleSave()}
          style={[styles.primaryBtn, { backgroundColor: tokens.accent, borderRadius: radii.pill }]}
        >
          <Text style={[styles.btnText, { color: tokens.onAccent }]}>Save profile</Text>
        </Pressable>
        {status ? <Text style={[styles.label, { color: tokens.accentText }]}>{status}</Text> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  card: { borderWidth: 1, gap: spacing.md },
  avatar: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  emoji: { fontSize: 42 },
  fieldGroup: { gap: spacing.xs },
  label: { fontSize: 13, fontWeight: '500' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  swatch: { width: TOUCH_TARGET_MIN_PX, height: TOUCH_TARGET_MIN_PX, borderWidth: 2 },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    fontSize: 14,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  btnText: { fontSize: 13, fontWeight: '600' },
});
