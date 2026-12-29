import { Ionicons } from '@expo/vector-icons';
import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { cardShadow, radius, spacing } from '@/theme/tokens';
import { haptics } from '@/utils/haptics';
import { AppText } from './AppText';

export type IoniconName = keyof typeof Ionicons.glyphMap;

// ---------------------------------------------------------------------------- Card
export interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  /** Adds default padding (16). Set false for custom inner layouts such as lists. */
  padded?: boolean;
  tone?: 'surface' | 'alt' | 'primary' | 'outline';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  elevation?: 'none' | 'card' | 'raised';
}

export function Card({
  children,
  style,
  onPress,
  padded = true,
  tone = 'surface',
  accessibilityLabel,
  accessibilityHint,
  elevation = 'card',
}: CardProps): React.JSX.Element {
  const { colors, isDark } = useTheme();

  const backgroundColor =
    tone === 'alt' ? colors.surfaceAlt : tone === 'primary' ? colors.primarySoft : tone === 'outline' ? 'transparent' : colors.surface;
  const borderColor = tone === 'primary' ? 'transparent' : tone === 'outline' ? colors.border : colors.border;

  const base: StyleProp<ViewStyle> = [
    styles.card,
    {
      backgroundColor,
      borderColor,
      padding: padded ? spacing.lg : 0,
    },
    elevation === 'card' ? (isDark ? undefined : cardShadow) : elevation === 'raised' ? cardShadow : undefined,
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={() => {
          haptics.tap();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [base, pressed ? { opacity: 0.86, transform: [{ scale: 0.995 }] } : null]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={base}>{children}</View>;
}

// ---------------------------------------------------------------------------- Pill
export type PillTone =
  | 'neutral'
  | 'primary'
  | 'accent'
  | 'success'
  | 'warning'
  | 'unnecessary'
  | 'danger'
  | 'info'
  | 'gold'
  | 'flame';

export interface PillProps {
  label: string;
  tone?: PillTone;
  icon?: IoniconName;
  /** Override both colours (used for specialty colours). */
  color?: string;
  soft?: string;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
}

export function Pill({ label, tone = 'neutral', icon, color, soft, size = 'sm', style }: PillProps): React.JSX.Element {
  const { colors } = useTheme();

  const toneColors: Record<PillTone, { fg: string; bg: string }> = {
    neutral: { fg: colors.textSecondary, bg: colors.surfaceAlt },
    primary: { fg: colors.primarySoftText, bg: colors.primarySoft },
    accent: { fg: colors.accentText, bg: colors.accentSoft },
    success: { fg: colors.success, bg: colors.successSoft },
    warning: { fg: colors.warning, bg: colors.warningSoft },
    unnecessary: { fg: colors.unnecessary, bg: colors.unnecessarySoft },
    danger: { fg: colors.danger, bg: colors.dangerSoft },
    info: { fg: colors.info, bg: colors.infoSoft },
    gold: { fg: colors.gold, bg: colors.goldSoft },
    flame: { fg: colors.flame, bg: colors.flameSoft },
  };

  const resolved = toneColors[tone];
  const fg = color ?? resolved.fg;
  const bg = soft ?? resolved.bg;
  const isSmall = size === 'sm';

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: bg,
          paddingVertical: isSmall ? 3 : 5,
          paddingHorizontal: isSmall ? 8 : 10,
        },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={isSmall ? 12 : 14} color={fg} style={{ marginRight: 4 }} /> : null}
      <AppText
        variant={isSmall ? 'caption' : 'smallStrong'}
        color={fg}
        numberOfLines={1}
        style={isSmall ? { fontWeight: '700' } : undefined}
      >
        {label}
      </AppText>
    </View>
  );
}

// ---------------------------------------------------------------------------- IconBadge
export interface IconBadgeProps {
  name: IoniconName;
  color?: string;
  soft?: string;
  size?: number;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
}

export function IconBadge({ name, color, soft, size = 40, iconSize, style }: IconBadgeProps): React.JSX.Element {
  const { colors } = useTheme();
  const fg = color ?? colors.primary;
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: soft ?? colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Ionicons name={name} size={iconSize ?? Math.round(size * 0.5)} color={fg} />
    </View>
  );
}

// ---------------------------------------------------------------------------- SectionHeader
export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({ title, subtitle, actionLabel, onAction, style }: SectionHeaderProps): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <AppText variant="subheading">{title}</AppText>
        {subtitle ? (
          <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={() => {
            haptics.tap();
            onAction();
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, paddingVertical: 4 })}
        >
          <AppText variant="smallStrong" color={colors.primary}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------- Divider
export function Divider({ style }: { style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const { colors } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.md }, style]} />;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
});
