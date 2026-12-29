import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText, type IoniconName } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export interface StatTileProps {
  icon: IoniconName;
  label: string;
  value: string;
  sub?: string;
  color?: string;
  soft?: string;
  style?: StyleProp<ViewStyle>;
}

/** Compact icon + value tile used for streak / XP / coins / trophies. */
export function StatTile({ icon, label, value, sub, color, soft, style }: StatTileProps): React.JSX.Element {
  const { colors } = useTheme();
  const fg = color ?? colors.primary;
  return (
    <View style={[styles.tile, { backgroundColor: soft ?? colors.surfaceAlt }, style]}>
      <View style={styles.topRow}>
        <Ionicons name={icon} size={15} color={fg} />
        <AppText variant="label" color={colors.textSecondary} style={{ marginLeft: 4, fontSize: 10 }} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <AppText variant="subheading" style={{ fontWeight: '800', marginTop: 3 }} numberOfLines={1}>
        {value}
      </AppText>
      {sub ? (
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ marginTop: 1 }}>
          {sub}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minWidth: 90,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
