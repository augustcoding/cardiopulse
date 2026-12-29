import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, IconBadge, Pill, type IoniconName } from '@/components/ui';
import { DEMOTION_SPOTS, PROMOTION_SPOTS, buildLeagueTable, weeklyXpFromLog, type LeagueMember } from '@/engine/league';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { LeagueState } from '@/types/progress';
import { formatCountdownToNextWeek, getWeekStartKey } from '@/utils/date';
import { formatNumber } from '@/utils/format';

export interface LeagueCardProps {
  xpLog: Record<string, number>;
  league: LeagueState;
  now: Date;
}

function initials(name: string): string {
  if (name === 'You') return 'Y';
  const cleaned = name.replace(/^Dr\.?\s*/i, '').trim();
  const parts = cleaned.split(/\s+/).filter((p) => /[A-Za-z]/.test(p));
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : '';
  return (first + last).toUpperCase();
}

const OUTCOME_VISUAL: Record<string, { icon: IoniconName; tone: 'success' | 'danger' | 'primary' | 'neutral' }> = {
  promoted: { icon: 'arrow-up-circle', tone: 'success' },
  demoted: { icon: 'arrow-down-circle', tone: 'danger' },
  held: { icon: 'shield-checkmark-outline', tone: 'primary' },
  unranked: { icon: 'ellipse-outline', tone: 'neutral' },
};

export function LeagueCard({ xpLog, league, now }: LeagueCardProps): React.JSX.Element {
  const { colors } = useTheme();
  const weekStart = getWeekStartKey(now);
  const weeklyXp = weeklyXpFromLog(xpLog, weekStart);

  const table = useMemo(
    () => buildLeagueTable({ weekStart, tier: league.tier, userXp: weeklyXp, now }),
    [league.tier, now, weekStart, weeklyXp],
  );
  const tierDef = table.tierDef;
  const last = league.lastResult;

  const lastMessage = last
    ? last.outcome === 'promoted'
      ? `Finished #${last.rank} of ${last.total} — promoted! +${last.rewardCoins} coins`
      : last.outcome === 'demoted'
        ? `Finished #${last.rank} — demoted. +${last.rewardCoins} coins`
        : last.outcome === 'unranked'
          ? 'You earned no XP last week, so you were unranked (no demotion).'
          : `Finished #${last.rank} of ${last.total} — held your place. +${last.rewardCoins} coins`
    : null;

  const lastVisual = OUTCOME_VISUAL[last?.outcome ?? 'unranked'] ?? OUTCOME_VISUAL.held!;

  const renderMember = (m: LeagueMember): React.JSX.Element => (
    <View
      key={m.id}
      style={[
        styles.memberRow,
        {
          backgroundColor: m.isUser ? colors.primarySoft : 'transparent',
          borderColor: m.isUser ? colors.primary : 'transparent',
        },
      ]}
    >
      <AppText
        variant="smallStrong"
        style={{ width: 26, textAlign: 'center' }}
        color={m.rank === 1 ? colors.gold : m.rank <= PROMOTION_SPOTS ? colors.success : m.rank > table.total - DEMOTION_SPOTS ? colors.danger : colors.textSecondary}
      >
        {m.rank}
      </AppText>
      <View
        style={[
          styles.avatar,
          { backgroundColor: m.isUser ? colors.primary : m.color },
        ]}
      >
        <AppText variant="caption" color="#FFFFFF" style={{ fontWeight: '800', fontSize: 11 }}>
          {initials(m.name)}
        </AppText>
      </View>
      <AppText
        variant={m.isUser ? 'bodyStrong' : 'small'}
        color={m.isUser ? colors.primarySoftText : colors.text}
        numberOfLines={1}
        style={{ flex: 1, marginLeft: spacing.sm }}
      >
        {m.isUser ? 'You' : m.name}
      </AppText>
      <AppText variant="smallStrong" color={m.isUser ? colors.primarySoftText : colors.textSecondary}>
        {formatNumber(m.xp)} XP
      </AppText>
    </View>
  );

  return (
    <View style={{ gap: spacing.md }}>
      {/* Last week's result */}
      {last && lastMessage ? (
        <Card style={{ backgroundColor: lastVisual.tone === 'success' ? colors.successSoft : lastVisual.tone === 'danger' ? colors.dangerSoft : colors.surfaceAlt, borderColor: 'transparent' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name={lastVisual.icon} size={22} color={lastVisual.tone === 'success' ? colors.success : lastVisual.tone === 'danger' ? colors.danger : colors.primary} />
            <View style={{ flex: 1, marginLeft: spacing.sm }}>
              <AppText variant="label" color={colors.textSecondary}>
                Last week&rsquo;s result
              </AppText>
              <AppText variant="smallStrong" style={{ marginTop: 2 }}>
                {lastMessage}
              </AppText>
            </View>
          </View>
        </Card>
      ) : null}

      {/* Tier header */}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <IconBadge name={tierDef.icon as IoniconName} color={tierDef.accent} soft={tierDef.accentSoft} size={46} iconSize={24} />
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <AppText variant="subheading">{tierDef.name}</AppText>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
              {tierDef.blurb}
            </AppText>
          </View>
          <Pill label={formatCountdownToNextWeek(now)} icon="time-outline" tone="primary" />
        </View>

        <View style={[styles.legendRow, { backgroundColor: colors.surfaceAlt }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              Top {PROMOTION_SPOTS} promote
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, justifyContent: 'flex-end' }}>
            <View style={[styles.legendDot, { backgroundColor: colors.danger }]} />
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              Bottom {DEMOTION_SPOTS} demote
            </AppText>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md }}>
          <AppText variant="bodyStrong">
            You are #{table.userRank} of {table.total}
          </AppText>
          <Pill
            label={`${formatNumber(weeklyXp)} XP this week`}
            tone={table.promotionZone ? 'success' : table.demotionZone ? 'danger' : 'primary'}
            icon="flash"
            size="md"
          />
        </View>
        <AppText variant="small" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
          {weeklyXp === 0
            ? 'Earn XP this week to enter the rankings. A 0-XP week is unranked and never demotes you.'
            : table.promotionZone
              ? `You are in the promotion zone — hold your place until the week resets in ${formatCountdownToNextWeek(now)}.`
              : table.demotionZone
                ? 'You are in the demotion zone — complete a case to climb out.'
                : `Win a few more cases to break into the top ${PROMOTION_SPOTS}.`}
        </AppText>
      </Card>

      {/* Table */}
      <Card padded={false} style={{ paddingVertical: spacing.sm, paddingHorizontal: spacing.sm }}>
        {table.members.map((m) => (
          <React.Fragment key={m.id}>
            {renderMember(m)}
            {m.rank === PROMOTION_SPOTS ? (
              <View style={styles.zoneDivider}>
                <View style={[styles.zoneLine, { backgroundColor: colors.success }]} />
                <AppText variant="caption" color={colors.success} style={{ marginHorizontal: 8, fontWeight: '700', fontSize: 10 }}>
                  PROMOTION ZONE
                </AppText>
                <View style={[styles.zoneLine, { backgroundColor: colors.success }]} />
              </View>
            ) : null}
            {m.rank === table.total - DEMOTION_SPOTS ? (
              <View style={styles.zoneDivider}>
                <View style={[styles.zoneLine, { backgroundColor: colors.danger }]} />
                <AppText variant="caption" color={colors.danger} style={{ marginHorizontal: 8, fontWeight: '700', fontSize: 10 }}>
                  DEMOTION ZONE
                </AppText>
                <View style={[styles.zoneLine, { backgroundColor: colors.danger }]} />
              </View>
            ) : null}
          </React.Fragment>
        ))}
      </Card>

      <AppText variant="caption" color={colors.textMuted}>
        Offline league simulation: 14 simulated peers are generated deterministically each week. The table updates as you
        study; results and coin rewards are settled when the week resets every Monday. Pull down to refresh.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    marginVertical: 1,
  },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.md,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  zoneDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  zoneLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    opacity: 0.6,
  },
});
