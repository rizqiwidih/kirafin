import { getUiCopy } from '@kirafin/core';
import { darkTheme, radii, spacing, TOUCH_TARGET_MIN_PX } from '@kirafin/ui';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OnboardingSlideIllustration } from '../../src/components/KirafinIllustrations';
import { usePreferencesStore } from '../../src/stores';
import { triggerHaptic } from '../../src/utils/haptics';

interface SlideItem {
  readonly id: 'wallets' | 'nfc' | 'budget' | 'sync';
  readonly title: string;
  readonly desc: string;
}

export default function OnboardingCarouselScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const locale = usePreferencesStore((s) => s.resolvedLocale);
  const copy = getUiCopy(locale);

  const listRef = useRef<FlatList<SlideItem>>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const slides: readonly SlideItem[] = [
    {
      id: 'wallets',
      title: copy.onboarding.slide1Title,
      desc: copy.onboarding.slide1Desc,
    },
    {
      id: 'nfc',
      title: copy.onboarding.slide2Title,
      desc: copy.onboarding.slide2Desc,
    },
    {
      id: 'budget',
      title: copy.onboarding.slide3Title,
      desc: copy.onboarding.slide3Desc,
    },
    {
      id: 'sync',
      title: copy.onboarding.slide4Title,
      desc: copy.onboarding.slide4Desc,
    },
  ];

  const isLastSlide = activeIndex >= slides.length - 1;

  function handleMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const idx = Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1));
    setActiveIndex(Math.max(0, Math.min(slides.length - 1, idx)));
  }

  function handleNext() {
    void triggerHaptic('light');
    if (!isLastSlide) {
      const nextIdx = activeIndex + 1;
      listRef.current?.scrollToIndex({ index: nextIdx, animated: true });
      setActiveIndex(nextIdx);
      return;
    }
    router.push('/onboarding/setup');
  }

  function handleSkip() {
    void triggerHaptic('light');
    router.push('/onboarding/setup');
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: darkTheme.bg }]}>
      <View style={styles.topBar}>
        <Text style={[styles.brandWordmark, { color: darkTheme.textPrimary }]}>Kirafin</Text>
        <Pressable
          accessibilityRole="button"
          onPress={handleSkip}
          style={({ pressed }) => [
            styles.skipBtn,
            {
              backgroundColor: darkTheme.surface,
              borderColor: darkTheme.borderSubtle,
              borderRadius: radii.full,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Text numberOfLines={1} style={[styles.skipText, { color: darkTheme.textPrimary }]}>
            {copy.common.skip}
          </Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={slides}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumEnd}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            <View style={styles.illustrationWrap}>
              <OnboardingSlideIllustration variant={item.id} />
            </View>
            <View style={styles.copyWrap}>
              <Text style={[styles.slideTitle, { color: darkTheme.textPrimary }]}>
                {item.title}
              </Text>
              <Text style={[styles.slideDesc, { color: darkTheme.textSecondary }]}>
                {item.desc}
              </Text>
            </View>
          </View>
        )}
      />

      <View style={styles.footer}>
        <View style={styles.dotsRow}>
          {slides.map((slide, idx) => {
            const active = idx === activeIndex;
            return (
              <View
                key={slide.id}
                style={[
                  styles.dot,
                  {
                    width: active ? 24 : 8,
                    backgroundColor: active ? darkTheme.accent : darkTheme.borderSubtle,
                  },
                ]}
              />
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={handleNext}
          style={({ pressed }) => [
            styles.ctaButton,
            {
              backgroundColor: darkTheme.accent,
              borderRadius: radii.full,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <Text style={[styles.ctaText, { color: darkTheme.onAccent }]}>
            {isLastSlide ? copy.onboarding.startNow : copy.common.next}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void triggerHaptic('light');
            router.push('/(auth)/login');
          }}
          style={styles.existingCloudBtn}
        >
          <Text style={[styles.existingCloudText, { color: darkTheme.textSecondary }]}>
            {locale === 'id'
              ? 'Sudah punya akun cloud? Masuk & pulihkan data'
              : 'Already have a cloud account? Sign in & restore'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  brandWordmark: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 20,
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  skipBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    minWidth: 76,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    flexShrink: 0,
  },
  skipText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 14,
    lineHeight: 20,
    includeFontPadding: false,
  },
  slide: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.xl,
  },
  illustrationWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 180,
  },
  copyWrap: {
    gap: spacing.sm,
  },
  slideTitle: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 28,
    lineHeight: 35,
    letterSpacing: -0.6,
  },
  slideDesc: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 15,
    lineHeight: 23,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.lg,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    height: 8,
    borderRadius: 9999,
  },
  ctaButton: {
    minHeight: TOUCH_TARGET_MIN_PX + 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  ctaText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 16,
    lineHeight: 22,
  },
  existingCloudBtn: {
    minHeight: TOUCH_TARGET_MIN_PX,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  existingCloudText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
    textAlign: 'center',
  },
});
