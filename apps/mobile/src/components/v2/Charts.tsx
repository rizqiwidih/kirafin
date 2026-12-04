import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useAppTheme } from '../../hooks/useAppTheme';

function buildPath(points: readonly number[], width: number, height: number): string {
  if (points.length === 0) return '';
  const max = Math.max(...points, 1);
  const step = points.length > 1 ? width / (points.length - 1) : width;
  return points
    .map((point, index) => {
      const x = index * step;
      const y = height - (point / max) * height;
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export function AreaChart({
  values,
  width,
  height,
}: {
  readonly values: readonly number[];
  readonly width: number;
  readonly height: number;
}) {
  const { tokens } = useAppTheme();
  const line = buildPath(values, width, height - 8);
  const area = `${line} L${width},${height} L0,${height} Z`;

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={tokens.accent} stopOpacity={0.45} />
          <Stop offset="1" stopColor={tokens.accent} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={area} fill="url(#areaFill)" />
      <Path d={line} stroke={tokens.accent} strokeWidth={2} fill="none" />
    </Svg>
  );
}

export function BarChart({
  values,
  width,
  height,
}: {
  readonly values: readonly number[];
  readonly width: number;
  readonly height: number;
}) {
  const { tokens } = useAppTheme();
  const max = Math.max(...values, 1);
  const gap = 6;
  const barWidth = values.length > 0 ? (width - gap * (values.length - 1)) / values.length : 0;
  const bars = values.map((value, slot) => {
    const barHeight = Math.max(4, (value / max) * height);
    return {
      id: `slot-${slot}-${value}`,
      x: slot * (barWidth + gap),
      y: height - barHeight,
      barHeight,
    };
  });

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="barFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={tokens.gradientMid} />
          <Stop offset="1" stopColor={tokens.gradientStart} />
        </LinearGradient>
      </Defs>
      {bars.map((bar) => (
        <Rect
          key={bar.id}
          x={bar.x}
          y={bar.y}
          width={barWidth}
          height={bar.barHeight}
          rx={barWidth / 2}
          fill="url(#barFill)"
        />
      ))}
    </Svg>
  );
}

export function ArcGauge({ value, size = 72 }: { readonly value: number; readonly size?: number }) {
  const { tokens } = useAppTheme();
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = Math.PI * radius;
  const ratio = Math.min(100, Math.max(0, value)) / 100;

  return (
    <Svg width={size} height={size / 2 + stroke}>
      <Path
        d={`M${stroke / 2},${size / 2} A${radius},${radius} 0 0 1 ${size - stroke / 2},${size / 2}`}
        stroke={tokens.borderSubtle}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
      />
      <Path
        d={`M${stroke / 2},${size / 2} A${radius},${radius} 0 0 1 ${size - stroke / 2},${size / 2}`}
        stroke={tokens.accent}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${circumference * ratio} ${circumference}`}
      />
    </Svg>
  );
}

export function ScoreRing({
  score,
  size = 96,
}: {
  readonly score: number;
  readonly size?: number;
}) {
  const { tokens } = useAppTheme();
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(100, Math.max(0, score)) / 100;

  return (
    <Svg width={size} height={size}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={tokens.borderSubtle}
        strokeWidth={stroke}
        fill="none"
      />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={tokens.accent}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${circumference * ratio} ${circumference}`}
        rotation={-90}
        origin={`${size / 2}, ${size / 2}`}
      />
    </Svg>
  );
}
