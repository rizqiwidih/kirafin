import { type AvatarStyle, avatarFrom } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppTheme } from '../../src/hooks/useAppTheme';
import { getMobileSupabase } from '../../src/services/supabase';
import { usePreferencesStore, useSessionStore } from '../../src/stores';

const STYLES: readonly AvatarStyle[] = ['animal', 'food', 'object'];
const BACKGROUNDS = [
  '#7A9A1E',
  '#3F6212',
  '#1C4B3B',
  '#4A2E6B',
  '#7A2E2E',
  '#1F4E79',
  '#5A3E1B',
  '#333333',
] as const;

export default function ProfileScreen() {
  const { tokens } = useAppTheme();
  const user = useSessionStore((s) => s.user);
  const nickname = usePreferencesStore((s) => s.nickname);

  const [style, setStyle] = useState<AvatarStyle>('animal');
  const [seed, setSeed] = useState(user.id);
  const [bg, setBg] = useState<string>(BACKGROUNDS[0]);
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
      <Text style={[styles.title, { color: tokens.textPrimary }]}>Profile & avatar</Text>

      <View
        style={[
          styles.card,
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.borderSubtle,
            borderRadius: radii.md,
            padding: spacing.md,
          },
        ]}
      >
        <View style={[styles.avatar, { backgroundColor: avatar.color, borderRadius: radii.full }]}>
          <Text style={styles.emoji}>{avatar.emoji}</Text>
        </View>

        <Text style={[styles.label, { color: tokens.textSecondary }]}>Style</Text>
        <View style={styles.row}>
          {STYLES.map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              onPress={() => setStyle(option)}
              style={[
                styles.chip,
                {
                  backgroundColor: style === option ? tokens.accent : tokens.surfaceElevated,
                  borderColor: style === option ? tokens.accent : tokens.borderControl,
                  borderRadius: radii.chip,
                },
              ]}
            >
              <Text
                style={[
                  styles.btnText,
                  { color: style === option ? tokens.onAccent : tokens.textPrimary },
                ]}
              >
                {option}
              </Text>
            </Pressable>
          ))}
        </View>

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
              borderRadius: radii.md,
            },
          ]}
        />

        <Text style={[styles.label, { color: tokens.textSecondary }]}>Background</Text>
        <View style={styles.row}>
          {BACKGROUNDS.map((color) => (
            <Pressable
              key={color}
              accessibilityRole="button"
              accessibilityLabel={`Background ${color}`}
              onPress={() => setBg(color)}
              style={[
                styles.swatch,
                {
                  backgroundColor: color,
                  borderColor: bg === color ? tokens.accent : tokens.borderSubtle,
                  borderRadius: radii.full,
                },
              ]}
            />
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => void handleSave()}
          style={[
            styles.primaryBtn,
            { backgroundColor: tokens.accent, borderRadius: radii.control },
          ]}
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
  title: { fontSize: 20, fontWeight: '700' },
  card: { borderWidth: 1, gap: 10 },
  avatar: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  emoji: { fontSize: 42 },
  label: { fontSize: 13, fontWeight: '500' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  swatch: { width: TOUCH_TARGET_MIN_PX, height: TOUCH_TARGET_MIN_PX, borderWidth: 2 },
  input: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  primaryBtn: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  btnText: { fontSize: 13, fontWeight: '600' },
});
