import { type ReactNode, useCallback } from 'react';
import { Pressable, type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { triggerHaptic } from '../../utils/haptics';

export interface FlipCardProps {
  readonly front: ReactNode;
  readonly back: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly accessibilityLabel?: string;
}

/**
 * Tap-to-flip card. Drag is intentionally not used here so vertical sheet drags
 * and horizontal carousels never compete with the flip gesture.
 */
export function FlipCard({ front, back, style, accessibilityLabel }: FlipCardProps) {
  const rotation = useSharedValue(0);
  const reduceMotion = useReducedMotion();

  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${rotation.value}deg` }],
    backfaceVisibility: 'hidden',
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${rotation.value + 180}deg` }],
    backfaceVisibility: 'hidden',
  }));

  const flip = useCallback(() => {
    void triggerHaptic('light');
    rotation.value = withTiming(rotation.value >= 90 ? 0 : 180, {
      duration: reduceMotion ? 0 : 450,
    });
  }, [reduceMotion, rotation]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={flip}
      style={[styles.container, style]}
    >
      <Animated.View style={[styles.face, frontStyle]}>{front}</Animated.View>
      <Animated.View style={[styles.face, backStyle]}>{back}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    position: 'relative',
  },
  face: {
    ...StyleSheet.absoluteFillObject,
  },
});
