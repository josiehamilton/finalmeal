import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Shows a spinner in place of the label and ignores presses. */
  busy?: boolean;
  /** Tells a screen reader a call is in flight while the label stays put (an optimistic button). */
  announceBusy?: boolean;
  /** `ghost` is the outlined button; `light` is the bone button (Continue with Apple); `secondary` is the raised-ash button used beside a primary; `danger` is the destructive one (Delete my account). */
  variant?: 'primary' | 'ghost' | 'light' | 'secondary' | 'danger';
  icon?: ReactNode;
  /** `compact` is the 40-point button used beside other content, such as Edit profile. */
  size?: 'regular' | 'compact';
  testID?: string;
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  busy = false,
  announceBusy = false,
  variant = 'primary',
  icon,
  size = 'regular',
  testID,
}: PrimaryButtonProps) {
  const inactive = disabled || busy;
  const labelColor =
    variant === 'primary'
      ? colors.white
      : variant === 'danger' || variant === 'light'
        ? colors.night
        : colors.bone;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: busy || announceBusy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        size === 'compact' && styles.compact,
        variantStyle[variant],
        disabled && !busy && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator testID="cta-busy" color={labelColor} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text
            style={[styles.label, size === 'compact' && styles.labelCompact, { color: labelColor }]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 54,
    borderRadius: radii.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { height: 40 },
  primary: { backgroundColor: colors.ember },
  ghost: { borderWidth: 1, borderColor: colors.lineStrong },
  light: { backgroundColor: colors.bone },
  secondary: { backgroundColor: colors.ashRaised },
  danger: { backgroundColor: colors.danger },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.85 },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: {
    fontFamily: fontFamily.uiBold,
    fontSize: 15,
    letterSpacing: 0.01 * 15,
  },
  labelCompact: { fontSize: 14 },
});

const variantStyle = {
  primary: styles.primary,
  ghost: styles.ghost,
  light: styles.light,
  secondary: styles.secondary,
  danger: styles.danger,
} as const;
