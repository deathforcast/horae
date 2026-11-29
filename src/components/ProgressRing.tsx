import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors } from '@/src/theme';

type ProgressRingProps = {
  progress: number;
  overtime: boolean;
  size?: number;
  stroke?: number;
  children?: ReactNode;
};

export function ProgressRing({ progress, overtime, size = 280, stroke = 14, children }: ProgressRingProps) {
  const clamped = Math.min(1, Math.max(0, progress));
  const radius = (size - stroke) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  const color = overtime ? colors.coral : colors.ember;

  return (
    <View style={{ width: size, height: size }} accessibilityRole="image">
      <Svg width={size} height={size}>
        <Circle cx={center} cy={center} r={radius} stroke={colors.lineStrong} strokeWidth={stroke} fill="none" />
        {clamped > 0 ? (
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - clamped)}
            transform={`rotate(-90 ${center} ${center})`}
          />
        ) : null}
      </Svg>
      <View style={styles.center} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
  },
});
