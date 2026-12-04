import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { type ReactNode, useRef, useState } from 'react';
import {
  LayoutAnimation,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAppTheme } from '../hooks/useAppTheme';
import { usePreferencesStore } from '../stores';
import { triggerHaptic } from '../utils/haptics';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export type DockSheetSnap = 'collapsed' | 'peek';

export interface DockableWhiteSheetProps {
  readonly title: string;
  readonly headerRight?: ReactNode;
  readonly initialSnap?: DockSheetSnap;
  readonly collapsedHint?: string;
  readonly children: ReactNode;
}

export function DockableWhiteSheet({
  title,
  headerRight,
  initialSnap = 'peek',
  collapsedHint,
  children,
}: DockableWhiteSheetProps) {
  const { tokens } = useAppTheme();
  const { height: windowHeight } = useWindowDimensions();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const [snap, setSnap] = useState<DockSheetSnap>(initialSnap);
  const snapRef = useRef<DockSheetSnap>(initialSnap);
  snapRef.current = snap;

  function applySnap(next: DockSheetSnap) {
    if (next === snapRef.current) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    void triggerHaptic('light');
    setSnap(next);
  }

  function toggleSnap() {
    applySnap(snap === 'collapsed' ? 'peek' : 'collapsed');
  }

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dy) > 12 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 24) {
          applySnap('collapsed');
        } else if (gesture.dy < -24) {
          applySnap('peek');
        }
      },
    }),
  ).current;

  const isCollapsed = snap === 'collapsed';
  const toggleLabel = isCollapsed
    ? locale === 'id'
      ? 'Buka panel'
      : 'Expand panel'
    : locale === 'id'
      ? 'Tutup panel'
      : 'Collapse panel';

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: tokens.sheetBg,
          borderColor: tokens.sheetBorder,
          maxHeight: Math.round(windowHeight * 0.76),
        },
        isCollapsed ? styles.containerCollapsed : null,
      ]}
    >
      <View {...panResponder.panHandlers} style={styles.dragZone}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={toggleLabel}
          onPress={toggleSnap}
          style={styles.handleHitArea}
        >
          <View style={[styles.dragHandle, { backgroundColor: tokens.sheetHandle }]} />
        </Pressable>

        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={toggleLabel}
            onPress={toggleSnap}
            style={styles.titleToggleBtn}
          >
            <Text style={[styles.title, { color: tokens.sheetTextPrimary }]} numberOfLines={1}>
              {title}
            </Text>
            <View style={[styles.chevronPill, { backgroundColor: tokens.sheetSurface }]}>
              {isCollapsed ? (
                <ChevronUp size={15} color={tokens.sheetTextPrimary} strokeWidth={2.2} />
              ) : (
                <ChevronDown size={15} color={tokens.sheetTextPrimary} strokeWidth={2.2} />
              )}
            </View>
          </Pressable>

          {headerRight}
        </View>

        {isCollapsed && collapsedHint ? (
          <Text style={[styles.collapsedHint, { color: tokens.sheetTextSecondary }]}>
            {collapsedHint}
          </Text>
        ) : null}
      </View>

      {!isCollapsed ? (
        <ScrollView
          style={styles.bodyScroll}
          contentContainerStyle={styles.body}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 14,
  },
  containerCollapsed: {
    paddingBottom: 14,
    gap: 6,
  },
  dragZone: {
    gap: 8,
  },
  handleHitArea: {
    paddingVertical: 4,
    alignItems: 'center',
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: '#D6DDD4',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minHeight: 36,
  },
  title: {
    fontFamily: 'Sora_700Bold',
    fontSize: 17,
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  chevronPill: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collapsedHint: {
    fontFamily: 'Sora_400Regular',
    fontSize: 12,
  },
  bodyScroll: { flexGrow: 0, flexShrink: 1 },
  body: {
    gap: 14,
  },
});
