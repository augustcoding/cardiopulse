import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, IconBadge } from '@/components/ui';
import { TROPHIES, TROPHY_TIER_COLORS } from '@/data/trophies';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { formatDateTime } from '@/utils/date';

export interface TrophyGridProps {
  unlocked: Record<string, string>;
}

/** Two-column grid of every trophy; unlocked ones show their earn date. */
export function TrophyGrid({ unlocked }: TrophyGridProps): React.JSX.Element {
  const { colors } = useTheme();
  const unlockedCount = TROPHIES.filter((t) => unlocked[t.id] !== undefined).length;

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="small" color={colors.textSecondary}>
          {unlockedCount} of {TROPHIES.length} unlocked
        </AppText>
      </View>
      <View style={styles.grid}>
        {TROPHIES.map((t) => {
          const earnedAt = unlocked[t.id];
          const earned = earnedAt !== undefined;
          const tier = TROPHY_TIER_COLORS[t.tier];
          return (
            <Card
              key={t.id}
              padded={false}
              style={[styles.cell, { padding: spacing.md, opacity: earned ? 1 : 0.78 }]}
              accessibilityLabel={`${t.name}: ${earned ? `unlocked ${formatDateTime(earnedAt)}` : `locked. ${t.description}`}`}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <IconBadge
                  name={t.icon}
                  size={38}
                  iconSize={19}
                  color={earned ? tier.color : colors.textMuted}
                  soft={earned ? tier.soft : colors.surfaceAlt}
                />
                {earned ? (
                  <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                ) : (
                  <Ionicons name="lock-closed" size={14} color={colors.textMuted} />
                )}
              </View>
              <AppText variant="smallStrong" color={earned ? colors.text : colors.textSecondary} style={{ marginTop: spacing.sm }} numberOfLines={2}>
                {t.name}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 3 }} numberOfLines={4}>
                {t.description}
              </AppText>
              <AppText variant="caption" color={earned ? colors.success : colors.textMuted} style={{ marginTop: 6, fontWeight: '700' }} numberOfLines={1}>
                {earned ? `Earned ${formatDateTime(earnedAt)}` : 'Locked'}
              </AppText>
            </Card>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  cell: {
    width: '48.4%',
  },
});
