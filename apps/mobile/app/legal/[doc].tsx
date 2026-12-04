import { radii, spacing } from '@kirafin/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
        style={styles.back}
      >
        <Text style={[styles.backText, { color: tokens.accentText }]}>Back</Text>
      </Pressable>

      <Text style={[styles.title, { color: tokens.textPrimary }]}>{document.title}</Text>
      <Text style={[styles.meta, { color: tokens.textMuted }]}>
        Last updated {document.lastUpdated}
      </Text>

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
  back: { minHeight: 44, justifyContent: 'center' },
  backText: { fontSize: 13, fontWeight: '600' },
  title: { fontSize: 22, fontWeight: '700' },
  meta: { fontSize: 12 },
  card: { borderWidth: 1, gap: 12 },
  body: { fontSize: 14, lineHeight: 21 },
});
