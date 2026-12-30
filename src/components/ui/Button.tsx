import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';
import { AppText } from './AppText';
import type { IoniconName } from './Card';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IoniconName;
  iconRight?: IoniconName;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  /** Set false for non-navigation actions that fire their own haptics. */
  haptic?: boolean;
}

const HEIGHT: Record<ButtonSize, number> = { sm: 38, md: 48, lg: 54 };
const TEXT_VARIANT: Record<ButtonSize, 'smallStrong' | 'bodyStrong' | 'subheading'> = {
  sm: 'smallStrong',
  md: 'bodyStrong',
  lg: 'subheading',
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  disabled = false,
  loading = false,
  fullWidth = true,
  style,
  accessibilityLabel,
  haptic = true,
}: ButtonProps): React.JSX.Element {
  const { colors } = useTheme();

  const palette: Record<ButtonVariant, { bg: string; pressedBg: string; fg: string; border?: string }> = {
    primary: { bg: colors.primary, pressedBg: colors.primaryPressed, fg: colors.onPrimary },
    secondary: { bg: colors.primarySoft, pressedBg: colors.primarySoft, fg: colors.primarySoftText },
    outline: { bg: 'transparent', pressedBg: colors.surfaceAlt, fg: colors.text, border: colors.borderStrong },
    ghost: { bg: 'transparent', pressedBg: colors.surfaceAlt, fg: colors.primary },
    danger: { bg: colors.danger, pressedBg: colors.danger, fg: isLight(colors.danger) ? '#3B0A0A' : '#FFFFFF' },
    success: { bg: colors.success, pressedBg: colors.success, fg: isLight(colors.success) ? '#04201E' : '#FFFFFF' },
  };
  const p = palette[variant];
  const iconSize = size === 'sm' ? 16 : size === 'md' ? 18 : 20;
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={() => {
        if (inactive) return;
        if (haptic) haptics.tap();
        onPress();
      }}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          height: HEIGHT[size],
          paddingHorizontal: size === 'sm' ? spacing.md : spacing.xl,
          backgroundColor: pressed ? p.pressedBg : p.bg,
          borderColor: p.border ?? 'transparent',
          borderWidth: p.border ? 1 : 0,
          opacity: inactive ? 0.5 : pressed ? 0.92 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={p.fg} style={{ marginRight: spacing.sm }} />
      ) : icon ? (
        <Ionicons name={icon} size={iconSize} color={p.fg} style={{ marginRight: spacing.sm }} />
      ) : null}
      <AppText variant={TEXT_VARIANT[size]} color={p.fg} numberOfLines={1} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
      {iconRight ? <Ionicons name={iconRight} size={iconSize} color={p.fg} style={{ marginLeft: spacing.sm }} /> : null}
    </Pressable>
  );
}

/** Rough luminance check so text/icon contrast stays accessible. */
function isLight(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length < 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
}

/** Compact icon-only pressable used in headers and list rows. */
export interface IconButtonProps {
  name: IoniconName;
  onPress: () => void;
  accessibilityLabel: string;
  color?: string;
  backgroundColor?: string;
  size?: number;
  iconSize?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({
  name,
  onPress,
  accessibilityLabel,
  color,
  backgroundColor,
  size = 40,
  iconSize = 20,
  disabled = false,
  style,
}: IconButtonProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptics.tap();
        onPress();
      }}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: backgroundColor ?? colors.surfaceAlt,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <Ionicons name={name} size={iconSize} color={color ?? colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
});
