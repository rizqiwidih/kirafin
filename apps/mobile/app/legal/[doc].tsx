import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ScreenHeader } from '../../src/components/v2/Headers';
import { helpDoc } from '../../src/content/legal/help';
import { privacyDoc } from '../../src/content/legal/privacy';
import { termsDoc } from '../../src/content/legal/terms';
import { useAppTheme } from '../../src/hooks/useAppTheme';

const DOCS = {
  help: helpDoc,
  privacy: privacyDoc,
  terms: termsDoc,
} as const;

export default function LegalDocScreen() {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const document = DOCS[(doc as keyof typeof DOCS) ?? 'help'] ?? helpDoc;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: tokens.bg }]}
      contentContainerStyle={[styles.content, { padding: spacing.md }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => router.back()}
        style={[
          styles.back,
          {
            backgroundColor: tokens.surfaceElevated,
            borderColor: tokens.borderSubtle,
            borderRadius: radii.pill,
          },
        ]}
      >
        <Text style={[styles.backText, { color: tokens.accentText }]}>Back</Text>
      </Pressable>

      <ScreenHeader title={document.title} subtitle={`Last updated ${document.lastUpdated}`} />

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
        {document.body.map((paragraph) => (
          <Text key={paragraph} style={[styles.body, { color: tokens.textSecondary }]}>
            {paragraph}
          </Text>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: 40 },
  back: {
    minHeight: TOUCH_TARGET_MIN_PX,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  backText: { fontSize: 13, fontWeight: '600' },
  card: { borderWidth: 1, gap: spacing.sm },
  body: { fontSize: 14, lineHeight: 21 },
});
