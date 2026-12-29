import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { cardShadow, radius, spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';
import { AppText } from './AppText';
import { Button } from './Button';
import { IconBadge, type IoniconName } from './Card';

// ---------------------------------------------------------------------------- SegmentedControl
export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: IoniconName;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
  accessibilityLabel,
}: SegmentedControlProps<T>): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const activeBg = isDark ? colors.surfaceRaised : colors.surface;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.segmented, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }, style]}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => {
              if (active) return;
              haptics.select();
              onChange(opt.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[
              styles.segment,
              active
                ? [{ backgroundColor: activeBg, borderColor: colors.border }, isDark ? null : cardShadow]
                : { borderColor: 'transparent' },
            ]}
          >
            {opt.icon ? (
              <Ionicons
                name={opt.icon}
                size={14}
                color={active ? colors.primary : colors.textSecondary}
                style={{ marginRight: 4 }}
              />
            ) : null}
            <AppText variant="smallStrong" color={active ? colors.text : colors.textSecondary} numberOfLines={1}>
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------- Chip
export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IoniconName;
  count?: number | string;
  /** Optional accent when selected (defaults to primary). */
  accent?: string;
  accentSoft?: string;
  style?: StyleProp<ViewStyle>;
}

export function Chip({ label, selected = false, onPress, icon, count, accent, accentSoft, style }: ChipProps): React.JSX.Element {
  const { colors } = useTheme();
  const fg = selected ? (accentSoft ? accent ?? colors.primary : colors.onPrimary) : colors.textSecondary;
  const bg = selected ? (accentSoft ?? accent ?? colors.primary) : colors.surface;
  return (
    <Pressable
      onPress={() => {
        haptics.select();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: bg,
          borderColor: selected ? 'transparent' : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={14} color={fg} style={{ marginRight: 5 }} /> : null}
      <AppText variant="smallStrong" color={fg} numberOfLines={1}>
        {label}
      </AppText>
      {count !== undefined ? (
        <View style={[styles.chipCount, { backgroundColor: selected ? 'rgba(255,255,255,0.25)' : colors.surfaceAlt }]}>
          <AppText variant="caption" color={fg} style={{ fontWeight: '700', fontSize: 11 }}>
            {count}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------- TextField
export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  hint?: string;
  error?: string | null;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: TextInputProps['style'];
  leftIcon?: IoniconName;
}

export function TextField({
  label,
  hint,
  error,
  containerStyle,
  inputStyle,
  leftIcon,
  multiline,
  ...rest
}: TextFieldProps): React.JSX.Element {
  const { colors } = useTheme();
  const [focused, setFocused] = React.useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;

  return (
    <View style={containerStyle}>
      {label ? (
        <AppText variant="label" color={colors.textSecondary} style={{ marginBottom: 6 }}>
          {label}
        </AppText>
      ) : null}
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: colors.inputBg,
            borderColor,
            alignItems: multiline ? 'flex-start' : 'center',
            paddingTop: multiline ? spacing.md : 0,
          },
        ]}
      >
        {leftIcon ? <Ionicons name={leftIcon} size={18} color={colors.textMuted} style={{ marginRight: spacing.sm }} /> : null}
        <TextInput
          {...rest}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.primary}
          style={[
            styles.input,
            {
              color: colors.text,
              height: multiline ? undefined : 46,
              minHeight: multiline ? 96 : undefined,
              textAlignVertical: multiline ? 'top' : 'center',
              paddingTop: multiline ? 0 : undefined,
            },
            inputStyle,
          ]}
        />
      </View>
      {error ? (
        <AppText variant="caption" color={colors.danger} style={{ marginTop: 5 }}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 5 }}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------- EmptyState
export interface EmptyStateProps {
  icon: IoniconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: IoniconName;
  compact?: boolean;
}

export function EmptyState({ icon, title, message, actionLabel, onAction, actionIcon, compact = false }: EmptyStateProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.empty, { paddingVertical: compact ? spacing.xl : spacing.xxxl }]}>
      <IconBadge name={icon} size={56} iconSize={26} />
      <AppText variant="subheading" align="center" style={{ marginTop: spacing.md }}>
        {title}
      </AppText>
      <AppText variant="small" color={colors.textSecondary} align="center" style={{ marginTop: spacing.xs, maxWidth: 300 }}>
        {message}
      </AppText>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          {...(actionIcon ? { icon: actionIcon } : {})}
          variant="secondary"
          size="sm"
          fullWidth={false}
          style={{ marginTop: spacing.lg }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    borderRadius: radius.md + 2,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 3,
    gap: 2,
  },
  segment: {
    flex: 1,
    minHeight: 36,
    borderRadius: radius.md - 2,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipCount: {
    marginLeft: 6,
    paddingHorizontal: 6,
    minWidth: 20,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrap: {
    flexDirection: 'row',
    borderRadius: radius.md,
    borderWidth: 1.2,
    paddingHorizontal: spacing.md,
    minHeight: 46,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  empty: {
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
});
