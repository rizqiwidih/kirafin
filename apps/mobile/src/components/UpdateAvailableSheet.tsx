import { getUiCopy } from '@kirafin/core';
import { radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { ArrowDownToLine } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../hooks/useAppTheme';
import { downloadAndInstallApk, type UpdateReleaseInfo } from '../services/updateService';
import { usePreferencesStore } from '../stores';
import { triggerHaptic } from '../utils/haptics';
import { WhiteBottomSheet } from './WhiteBottomSheet';

export interface UpdateAvailableSheetProps {
  readonly release: UpdateReleaseInfo | null;
  readonly onDismiss: () => void;
}

export function UpdateAvailableSheet({ release, onDismiss }: UpdateAvailableSheetProps) {
  const { tokens } = useAppTheme();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const copy = getUiCopy(locale);

  const [downloading, setDownloading] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleStartUpdate() {
    if (!release || downloading) return;
    void triggerHaptic('medium');
    setErrorMsg(null);
    setDownloading(true);
    setProgressPct(0);
    try {
      await downloadAndInstallApk({
        release,
        onProgress: setProgressPct,
      });
      void triggerHaptic('success');
      onDismiss();
    } catch {
      void triggerHaptic('error');
      setErrorMsg(copy.update.downloadFailed);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <WhiteBottomSheet
      visible={Boolean(release)}
      onClose={downloading ? () => {} : onDismiss}
      snapPoints={['58%', '76%']}
      scrollable
    >
      {release ? (
        <View style={styles.container}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: tokens.accent, borderRadius: radii.full },
            ]}
          >
            <ArrowDownToLine size={24} color={tokens.onAccent} strokeWidth={2.2} />
          </View>

          <View style={styles.headerText}>
            <Text style={[styles.title, { color: tokens.sheetTextPrimary }]}>
              {copy.update.sheetTitle}
            </Text>
            <View
              style={[
                styles.versionPill,
                { backgroundColor: tokens.sheetSurface, borderRadius: radii.full },
              ]}
            >
              <Text style={[styles.versionText, { color: tokens.sheetAccentText }]}>
                v{release.version}
              </Text>
            </View>
          </View>

          {release.releaseNotes ? (
            <View
              style={[
                styles.notesBox,
                {
                  backgroundColor: tokens.sheetSurface,
                  borderRadius: radii.md,
                  padding: spacing.md,
                },
              ]}
            >
              <Text style={[styles.notesText, { color: tokens.sheetTextPrimary }]}>
                {release.releaseNotes}
              </Text>
            </View>
          ) : null}

          {downloading ? (
            <View style={styles.progressWrap}>
              <View style={styles.progressLabels}>
                <Text style={[styles.progressText, { color: tokens.sheetTextSecondary }]}>
                  {copy.update.downloading}
                </Text>
                <Text style={[styles.progressPct, { color: tokens.sheetTextPrimary }]}>
                  {progressPct}%
                </Text>
              </View>
              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: tokens.sheetSurface, borderRadius: radii.full },
                ]}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${progressPct}%`,
                      backgroundColor: tokens.accent,
                      borderRadius: radii.full,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}

          {errorMsg ? (
            <Text style={[styles.errorText, { color: tokens.expense }]}>{errorMsg}</Text>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={downloading}
              onPress={() => void handleStartUpdate()}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: tokens.accent,
                  borderRadius: radii.full,
                  opacity: downloading ? 0.6 : pressed ? 0.9 : 1,
                },
              ]}
            >
              <Text style={[styles.primaryBtnText, { color: tokens.onAccent }]}>
                {copy.update.updateNow}
              </Text>
            </Pressable>

            {!downloading ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void triggerHaptic('light');
                  onDismiss();
                }}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    backgroundColor: tokens.sheetSurface,
                    borderRadius: radii.full,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: tokens.sheetTextPrimary }]}>
                  {copy.update.later}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </WhiteBottomSheet>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  iconCircle: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  title: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 20,
    fontWeight: '700',
    flexShrink: 1,
  },
  versionPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  versionText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 12,
    fontWeight: '700',
  },
  notesBox: {
    gap: 6,
  },
  notesText: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 13,
    lineHeight: 20,
  },
  progressWrap: {
    gap: 8,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressText: {
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 13,
  },
  progressPct: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  errorText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
  },
  actions: {
    gap: 10,
  },
  primaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 4,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  primaryBtnText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: TOUCH_TARGET_MIN_PX + 2,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  secondaryBtnText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 14,
    fontWeight: '600',
  },
});
