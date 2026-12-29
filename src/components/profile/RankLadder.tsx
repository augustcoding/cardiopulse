import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, IconBadge, Pill, ProgressBar, type IoniconName } from '@/components/ui';
import { RANKS, getRankProgress } from '@/engine/ranks';
import { formatNumber } from '@/utils/format';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';

export interface RankLadderProps {
  xp: number;
  trophyCount: number;
}

/** Vertical ladder from Intern to Super Specialist with the user's live position. */
export function RankLadder({ xp, trophyCount }: RankLadderProps): React.JSX.Element {
  const { colors } = useTheme();
  const progress = getRankProgress(xp, trophyCount);

  return (
    <View style={{ gap: spacing.md }}>
      <Card tone="alt">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <AppText variant="label" color={colors.textSecondary}>
              Current rank
            </AppText>
            <AppText variant="subheading">{progress.current.name}</AppText>
          </View>
          {progress.next ? (
            <Pill label={`Next: ${progress.next.name}`} tone="primary" icon="trending-up-outline" />
          ) : (
            <Pill label="Top rank" tone="gold" icon="trophy-outline" />
          )}
        </View>
        {progress.next ? (
          <>
            <ProgressBar value={progress.progress} height={8} style={{ marginTop: spacing.md }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {progress.xpToNext > 0
                  ? `${formatNumber(progress.xpToNext)} XP to go`
                  : 'XP requirement met'}
                {progress.trophiesToNext > 0
                  ? ` · ${progress.trophiesToNext} more ${progress.trophiesToNext === 1 ? 'trophy' : 'trophies'}`
                  : ' · trophy requirement met'}
              </AppText>
              <AppText variant="caption" color={colors.textMuted}>
                {formatNumber(xp)} XP
              </AppText>
            </View>
          </>
        ) : (
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
            You have reached the highest rank. Keep your clinical reasoning sharp by replaying cases for a perfect score.
          </AppText>
        )}
      </Card>

      {RANKS.map((tier, index) => {
        const achieved = index <= progress.index;
        const isCurrent = index === progress.index;
        const isLast = index === RANKS.length - 1;
        return (
          <View key={tier.id} style={styles.row}>
            <View style={styles.rail}>
              <IconBadge
                name={tier.icon as IoniconName}
                size={40}
                iconSize={20}
                color={achieved ? (isCurrent ? colors.onPrimary : colors.primary) : colors.textMuted}
                soft={achieved ? (isCurrent ? colors.primary : colors.primarySoft) : colors.surfaceAlt}
              />
              {!isLast ? (
                <View
                  style={[
                    styles.connector,
                    { backgroundColor: index < progress.index ? colors.primary : colors.border },
                  ]}
                />
              ) : null}
            </View>
            <View
              style={[
                styles.content,
                {
                  backgroundColor: isCurrent ? colors.primarySoft : 'transparent',
                  borderColor: isCurrent ? colors.primary : 'transparent',
                  marginBottom: isLast ? 0 : spacing.sm,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                  <AppText variant="bodyStrong" color={isCurrent ? colors.primarySoftText : colors.text}>
                    {tier.name}
                  </AppText>
                  {achieved && !isCurrent ? (
                    <Ionicons name="checkmark-circle" size={16} color={colors.success} style={{ marginLeft: 6 }} />
                  ) : null}
                </View>
                {isCurrent ? (
                  <Pill label="You are here" tone="primary" />
                ) : !achieved ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Ionicons name="lock-closed" size={12} color={colors.textMuted} />
                    <AppText variant="caption" color={colors.textMuted} style={{ marginLeft: 4 }}>
                      Locked
                    </AppText>
                  </View>
                ) : null}
              </View>
              <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
                {formatNumber(tier.minXp)} XP · {tier.minTrophies} {tier.minTrophies === 1 ? 'trophy' : 'trophies'}
              </AppText>
              <AppText variant="small" color={isCurrent ? colors.primarySoftText : colors.textSecondary} style={{ marginTop: 4 }}>
                {tier.blurb}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  rail: {
    width: 40,
    alignItems: 'center',
  },
  connector: {
    width: 2,
    flex: 1,
    marginVertical: 4,
  },
  content: {
    flex: 1,
    marginLeft: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
