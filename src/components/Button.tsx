import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, fonts } from '@/src/theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  tone?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  fill?: boolean;
  testID?: string;
};

export function Button({ label, onPress, tone = 'primary', disabled = false, fill = false, testID }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        tone === 'primary' && styles.primary,
        tone === 'ghost' && styles.ghost,
        tone === 'danger' && styles.danger,
        fill && styles.fill,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <Text
        style={[
          styles.label,
          tone === 'primary' && styles.primaryLabel,
          tone === 'ghost' && styles.ghostLabel,
          tone === 'danger' && styles.dangerLabel,
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  fill: {
    flex: 1,
  },
  primary: {
    backgroundColor: colors.ember,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  danger: {
    backgroundColor: colors.coral,
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.4,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 16,
  },
  primaryLabel: {
    color: colors.emberInk,
  },
  ghostLabel: {
    color: colors.text,
  },
  dangerLabel: {
    color: colors.coralInk,
  },
});
