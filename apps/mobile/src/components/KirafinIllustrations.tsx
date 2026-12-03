import { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../hooks/useAppTheme';

export function NfcTapIllustration({ active = false }: { readonly active?: boolean }) {
  const { tokens } = useAppTheme();
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    if (!active) {
      pulse.setValue(0.45);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.35, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 8 }}>
      <Animated.View style={{ opacity: active ? pulse : 1 }}>
        <Svg width={210} height={152} viewBox="0 0 210 152" fill="none">
          <Rect
            x={32}
            y={12}
            width={88}
            height={128}
            rx={18}
            fill="#161A16"
            stroke="#525852"
            strokeWidth={2.5}
          />
          <Rect x={58} y={22} width={36} height={10} rx={5} fill="#2A302A" />
          <Circle cx={67} cy={27} r={2.5} fill="#8E928E" />
          <Circle cx={84} cy={27} r={2.5} fill="#8E928E" />

          <Path
            d="M118 46C124 51 127 59 127 67C127 75 124 83 118 88"
            stroke={tokens.sheetAccentText}
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Path
            d="M126 38C134 46 138 56 138 67C138 78 134 88 126 96"
            stroke={tokens.sheetAccentText}
            strokeWidth={2.5}
            strokeLinecap="round"
            opacity={0.75}
          />

          <Rect
            x={96}
            y={50}
            width={92}
            height={58}
            rx={12}
            fill={tokens.accent}
            stroke="#111111"
            strokeWidth={2}
          />
          <Rect x={108} y={64} width={16} height={12} rx={3} fill="#111111" opacity={0.85} />
          <Line
            x1={108}
            y1={92}
            x2={148}
            y2={92}
            stroke="#111111"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Line
            x1={158}
            y1={92}
            x2={176}
            y2={92}
            stroke="#111111"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

export function OnboardingSlideIllustration({
  variant,
}: {
  readonly variant: 'wallets' | 'nfc' | 'budget' | 'sync';
}) {
  if (variant === 'nfc') {
    return <NfcTapIllustration active={false} />;
  }

  if (variant === 'wallets') {
    return (
      <Svg width={210} height={152} viewBox="0 0 210 152" fill="none">
        <Rect
          x={24}
          y={32}
          width={144}
          height={90}
          rx={16}
          fill="#1D221D"
          stroke="#3F6212"
          strokeWidth={2}
        />
        <Rect
          x={42}
          y={20}
          width={144}
          height={90}
          rx={16}
          fill="#161A16"
          stroke="#8E928E"
          strokeWidth={1.5}
        />
        <Rect x={34} y={48} width={144} height={88} rx={16} fill="#C8F71F" />
        <Rect x={50} y={64} width={22} height={16} rx={4} fill="#111111" />
        <Line
          x1={50}
          y1={112}
          x2={116}
          y2={112}
          stroke="#111111"
          strokeWidth={4}
          strokeLinecap="round"
        />
        <Line
          x1={126}
          y1={112}
          x2={160}
          y2={112}
          stroke="#111111"
          strokeWidth={4}
          strokeLinecap="round"
          opacity={0.45}
        />
      </Svg>
    );
  }

  if (variant === 'budget') {
    return (
      <Svg width={210} height={152} viewBox="0 0 210 152" fill="none">
        <Rect
          x={26}
          y={24}
          width={158}
          height={104}
          rx={18}
          fill="#161A16"
          stroke="#2D342D"
          strokeWidth={2}
        />
        <Rect x={44} y={44} width={122} height={12} rx={6} fill="#252B25" />
        <Rect x={44} y={44} width={88} height={12} rx={6} fill="#C8F71F" />
        <Rect x={44} y={70} width={122} height={12} rx={6} fill="#252B25" />
        <Rect x={44} y={70} width={64} height={12} rx={6} fill="#7A9A1E" />
        <Rect x={44} y={96} width={122} height={12} rx={6} fill="#252B25" />
        <Rect x={44} y={96} width={104} height={12} rx={6} fill="#4ADE80" />
      </Svg>
    );
  }

  return (
    <Svg width={210} height={152} viewBox="0 0 210 152" fill="none">
      <Rect
        x={30}
        y={30}
        width={150}
        height={94}
        rx={18}
        fill="#161A16"
        stroke="#2D342D"
        strokeWidth={2}
      />
      <Circle cx={74} cy={77} r={22} fill="#7A9A1E" />
      <Circle cx={136} cy={77} r={22} fill="#C8F71F" />
      <Path d="M96 77H114" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" />
      <Circle cx={105} cy={77} r={5} fill="#FFFFFF" />
    </Svg>
  );
}
