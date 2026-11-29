import Svg, { Circle, Path } from 'react-native-svg';

type IconProps = {
  color: string;
  size?: number;
};

export function TodayIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="8" stroke={color} strokeWidth={1.8} />
      <Circle
        cx="12"
        cy="12"
        r="8"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeDasharray="18 40"
        transform="rotate(-90 12 12)"
      />
    </Svg>
  );
}

export function WorkoutIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="5.5" r="2" stroke={color} strokeWidth={1.8} />
      <Path
        d="M12 8.5v5.2M8.2 11.2h7.6M9 20.5l3-6.8 3 6.8"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function HistoryIcon({ color, size = 22 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 7.5h14M5 12h14M5 16.5h9" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}
