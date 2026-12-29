import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View } from 'react-native';

import { FlipCard } from '@/components/FlipCard';
import {
  AnimatedProgressBar,
  AppText,
  Button,
  Card,
  Chip,
  IconBadge,
  IconButton,
  Pill,
  Ring,
  type PillTone,
} from '@/components/ui';
import { TROPHY_MAP, TROPHY_TIER_COLORS } from '@/data/trophies';
import { GRADE_DESCRIPTIONS, GRADE_LABELS } from '@/engine/scoring';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { CaseAnswers, ClinicalCase } from '@/types/case';
import type { CaseResult, Grade } from '@/types/progress';
import { haptics } from '@/utils/haptics';
import { SummaryExplanation } from './SummaryExplanation';
import { SummaryMcqs } from './SummaryMcqs';

type SummaryTab = 'explanation' | 'points' | 'pitfalls' | 'cards' | 'mcqs';

const TABS: readonly { value: SummaryTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'explanation', label: 'Explanation', icon: 'reader-outline' },
  { value: 'points', label: 'Key Points', icon: 'bulb-outline' },
  { value: 'pitfalls', label: 'Pitfalls', icon: 'warning-outline' },
  { value: 'cards', label: 'Flashcards', icon: 'albums-outline' },
  { value: 'mcqs', label: 'MCQs', icon: 'help-circle-outline' },
];

const GRADE_TONE: Record<Grade, PillTone> = {
  distinction: 'gold',
  strong: 'success',
  developing: 'warning',
  needs_review: 'danger',
};

function useCountUp(target: number, duration = 900, delay = 200): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    // Nothing to animate for a zero score — the initial state is already 0.
    if (target <= 0) return;
    const anim = new Animated.Value(0);
    const listenerId = anim.addListener(({ value: v }) => {
      setValue(Math.round(v * target));
    });
    const animation = Animated.timing(anim, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start(({ finished }) => {
      if (finished) setValue(target);
    });
    return () => {
      animation.stop();
      anim.removeListener(listenerId);
    };
  }, [delay, duration, target]);

  return value;
}

interface BookmarkRowProps {
  bookmarkId: string;
  caseId: string;
  caseTitle: string;
  kind: 'keyPoint' | 'pitfall';
  index: number;
  text: string;
}

function BookmarkRow({ bookmarkId, caseId, caseTitle, kind, index, text }: BookmarkRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const saved = useAppStore((s) => s.bookmarks.some((b) => b.id === bookmarkId));
  const toggleBookmark = useAppStore((s) => s.toggleBookmark);

  const isPitfall = kind === 'pitfall';

  return (
    <Card padded={false} style={{ padding: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View
          style={[
            styles.indexBadge,
            { backgroundColor: isPitfall ? colors.dangerSoft : colors.primarySoft },
          ]}
        >
          {isPitfall ? (
            <Ionicons name="warning-outline" size={15} color={colors.danger} />
          ) : (
            <AppText variant="caption" color={colors.primarySoftText} style={{ fontWeight: '800' }}>
              {index + 1}
            </AppText>
          )}
        </View>
        <AppText variant="body" style={{ flex: 1, marginLeft: spacing.sm, marginRight: spacing.xs }}>
          {text}
        </AppText>
        <IconButton
          name={saved ? 'bookmark' : 'bookmark-outline'}
          onPress={() => {
            const nowSaved = toggleBookmark({ id: bookmarkId, caseId, caseTitle, kind, text });
            if (nowSaved) haptics.success();
            else haptics.tap();
          }}
          accessibilityLabel={saved ? 'Remove bookmark' : 'Bookmark this pearl'}
          color={saved ? colors.primary : colors.textMuted}
          backgroundColor={saved ? colors.primarySoft : 'transparent'}
          size={36}
          iconSize={19}
        />
      </View>
      {saved ? (
        <View style={{ marginLeft: 36, marginTop: 2 }}>
          <Pill label="Saved to Pearls" tone="primary" icon="bookmark" />
        </View>
      ) : null}
    </Card>
  );
}

export interface SummaryStepProps {
  caseData: ClinicalCase;
  result: CaseResult;
  answers: CaseAnswers;
  onPlayFollowUp: (followUp: ClinicalCase) => void;
  onReplay: () => void;
  onNextCase: () => void;
}

export function SummaryStep({ caseData, result, onPlayFollowUp, onReplay, onNextCase }: SummaryStepProps): React.JSX.Element {
  const { colors } = useTheme();
  const [tab, setTab] = useState<SummaryTab>('explanation');
  const [revealedCards, setRevealedCards] = useState<Record<string, boolean>>({});
  const animatedScore = useCountUp(result.breakdown.total);
  const score = result.breakdown.total;
  const { breakdown } = result;

  // One-shot success feedback when the summary mounts.
  const celebrated = useRef(false);
  useEffect(() => {
    if (celebrated.current) return;
    celebrated.current = true;
    if (breakdown.total >= 70) haptics.success();
    else haptics.warning();
  }, [breakdown.total]);

  const gradeTone = GRADE_TONE[breakdown.grade];
  const ringColor =
    breakdown.grade === 'distinction'
      ? colors.gold
      : breakdown.grade === 'strong'
        ? colors.success
        : breakdown.grade === 'developing'
          ? colors.warning
          : colors.danger;

  const followUp = caseData.followUp;

  return (
    <View style={{ gap: spacing.md }}>
      {/* ------------------------------------------------------------ Score hero */}
      <Card>
        <View style={styles.heroTop}>
          <AppText variant="label" color={colors.primary}>
            Case Complete
          </AppText>
          <Pill label={GRADE_LABELS[breakdown.grade]} tone={gradeTone} icon="ribbon-outline" size="md" />
        </View>

        <View style={styles.heroMain}>
          <Ring size={124} stroke={11} progress={score / 100} color={ringColor}>
            <View style={{ alignItems: 'center' }}>
              <AppText variant="display" color={ringColor} style={{ fontSize: 38, lineHeight: 42 }}>
                {animatedScore}
              </AppText>
              <AppText variant="caption" color={colors.textMuted} style={{ marginTop: -2 }}>
                out of 100
              </AppText>
            </View>
          </Ring>
          <View style={{ flex: 1, marginLeft: spacing.lg }}>
            <AppText variant="subheading">
              {breakdown.grade === 'distinction'
                ? 'Exceptional reasoning'
                : breakdown.grade === 'strong'
                  ? 'Strong clinical reasoning'
                  : breakdown.grade === 'developing'
                    ? 'Developing clinician'
                    : 'Needs review'}
            </AppText>
            <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 4 }}>
              {GRADE_DESCRIPTIONS[breakdown.grade]}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2, marginTop: spacing.sm }}>
              {result.newBest ? <Pill label="New best" tone="gold" icon="star" /> : null}
              {breakdown.zeroOverTesting ? <Pill label="Zero over-testing" tone="success" icon="shield-checkmark-outline" /> : null}
              {breakdown.safeManagement ? <Pill label="No harmful actions" tone="success" icon="checkmark-circle-outline" /> : null}
            </View>
          </View>
        </View>

        {/* Breakdown bars */}
        <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
          <BreakdownRow
            label="Investigation Stewardship"
            score={breakdown.stewardship.score}
            max={breakdown.stewardship.max}
            color={colors.primary}
            delay={250}
            detail={`${breakdown.stewardship.essentialOrdered}/${breakdown.stewardship.essentialTotal} essential · ${breakdown.stewardship.helpfulOrdered}/${breakdown.stewardship.helpfulTotal} helpful · ${breakdown.stewardship.unnecessaryOrdered} unnecessary · ${breakdown.stewardship.harmfulOrdered} harmful`}
          />
          <BreakdownRow
            label="Diagnosis Accuracy"
            score={breakdown.diagnosis.score}
            max={breakdown.diagnosis.max}
            color={colors.accent}
            delay={380}
            detail={
              breakdown.diagnosis.primaryCorrect
                ? breakdown.diagnosis.comorbidityMax > 0
                  ? `Primary correct · secondary findings ${breakdown.diagnosis.correctComorbiditiesSelected}/${breakdown.diagnosis.correctComorbiditiesTotal}${breakdown.diagnosis.incorrectComorbiditiesSelected > 0 ? ` · ${breakdown.diagnosis.incorrectComorbiditiesSelected} incorrect` : ''}`
                  : 'Primary diagnosis correct'
                : 'Primary diagnosis incorrect'
            }
          />
          <BreakdownRow
            label="Management Quality"
            score={breakdown.management.score}
            max={breakdown.management.max}
            color={colors.success}
            delay={510}
            detail={`${breakdown.management.essentialSelected}/${breakdown.management.essentialTotal} essential actions · ${breakdown.management.helpfulSelected}/${breakdown.management.helpfulTotal} helpful${breakdown.management.harmfulSelected > 0 ? ` · ${breakdown.management.harmfulSelected} harmful selected` : ''}${breakdown.management.unnecessarySelected > 0 ? ` · ${breakdown.management.unnecessarySelected} unnecessary` : ''}`}
          />
        </View>

        {/* Rewards */}
        <View style={[styles.rewardsRow, { borderTopColor: colors.border }]}>
          <RewardTile icon="flash" label="XP" value={`+${result.xpEarned}`} color={colors.accent} soft={colors.accentSoft} />
          <RewardTile icon="cash" label="Coins" value={`+${result.coinsEarned}`} color={colors.gold} soft={colors.goldSoft} />
          <RewardTile icon="flame" label="Streak" value={`${result.streakAfter} day${result.streakAfter === 1 ? '' : 's'}`} color={colors.flame} soft={colors.flameSoft} />
        </View>

        {result.isReplay ? (
          <AppText variant="caption" color={colors.textMuted} style={{ marginTop: spacing.sm }}>
            Replay reward (35% of base){result.improvementBonusXp > 0 ? ` + ${result.improvementBonusXp} XP new-best bonus` : ''}.
            {!result.newBest ? ' Beat your previous best for an improvement bonus.' : ''}
          </AppText>
        ) : null}

        {/* Trophies unlocked in this attempt */}
        {result.newTrophies.length > 0 ? (
          <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
            <AppText variant="label" color={colors.gold}>
              Trophies unlocked
            </AppText>
            {result.newTrophies.map((id) => {
              const def = TROPHY_MAP[id];
              if (!def) return null;
              const tier = TROPHY_TIER_COLORS[def.tier];
              return (
                <View key={id} style={[styles.trophyRow, { backgroundColor: tier.soft }]}>
                  <IconBadge name={def.icon} color={tier.color} soft={colors.surface} size={34} iconSize={18} />
                  <View style={{ flex: 1, marginLeft: spacing.sm }}>
                    <AppText variant="bodyStrong" color={tier.color}>
                      {def.name}
                    </AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {def.description}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
      </Card>

      {/* ------------------------------------------------------------ Follow-up visit */}
      {followUp ? (
        <Card style={{ backgroundColor: colors.accentSoft, borderColor: colors.accent }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <IconBadge name="arrow-redo-outline" color={colors.accent} soft={colors.surface} size={42} iconSize={22} />
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <AppText variant="label" color={colors.accentText}>
                Patient Returns · Follow-Up Visit
              </AppText>
              <AppText variant="subheading" color={colors.accentText} style={{ marginTop: 2 }}>
                {followUp.title}
              </AppText>
            </View>
          </View>
          <AppText variant="small" color={colors.accentText} style={{ marginTop: spacing.sm }}>
            {followUp.subtitle}. Continue the same patient&rsquo;s journey with a short follow-up case.
          </AppText>
          <Button
            label="Play Follow-Up Visit"
            icon="arrow-forward"
            variant="primary"
            onPress={() => onPlayFollowUp(followUp)}
            style={{ marginTop: spacing.md }}
          />
        </Card>
      ) : null}

      {/* ------------------------------------------------------------ Learning tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.xs + 2, paddingVertical: spacing.xs, paddingRight: spacing.md }}
      >
        {TABS.map((t) => (
          <Chip key={t.value} label={t.label} icon={t.icon} selected={tab === t.value} onPress={() => setTab(t.value)} />
        ))}
      </ScrollView>

      {tab === 'explanation' ? <SummaryExplanation caseData={caseData} result={result} /> : null}

      {tab === 'points' ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="small" color={colors.textSecondary}>
            Bookmark pearls to revisit them later in Learn → Pearls.
          </AppText>
          {caseData.keyPoints.map((point, index) => (
            <BookmarkRow
              key={`${caseData.id}-kp-${index}`}
              bookmarkId={`${caseData.id}:keyPoint:${index}`}
              caseId={caseData.id}
              caseTitle={caseData.title}
              kind="keyPoint"
              index={index}
              text={point}
            />
          ))}
        </View>
      ) : null}

      {tab === 'pitfalls' ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="small" color={colors.textSecondary}>
            Common mistakes to avoid — bookmark them so they stick.
          </AppText>
          {caseData.pitfalls.map((point, index) => (
            <BookmarkRow
              key={`${caseData.id}-pf-${index}`}
              bookmarkId={`${caseData.id}:pitfall:${index}`}
              caseId={caseData.id}
              caseTitle={caseData.title}
              kind="pitfall"
              index={index}
              text={point}
            />
          ))}
        </View>
      ) : null}

      {tab === 'cards' ? (
        <View style={{ gap: spacing.md }}>
          <Card tone="alt" style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="checkmark-circle" size={20} color={colors.success} />
            <AppText variant="small" color={colors.textSecondary} style={{ flex: 1, marginLeft: spacing.sm }}>
              Unlocked in Learn → Flashcards. Rate them Again / Good / Easy there to schedule spaced reviews.
            </AppText>
          </Card>
          {caseData.flashcards.map((fc, index) => {
            const isRevealed = revealedCards[fc.id] === true;
            return (
              <FlipCard
                key={fc.id}
                front={fc.front}
                back={fc.back}
                revealed={isRevealed}
                frontLabel={`Card ${index + 1} · Question`}
                onToggle={() => setRevealedCards((prev) => ({ ...prev, [fc.id]: !isRevealed }))}
              />
            );
          })}
        </View>
      ) : null}

      {tab === 'mcqs' ? <SummaryMcqs caseId={caseData.id} mcqs={caseData.mcqs} /> : null}

      {/* ------------------------------------------------------------ Next actions */}
      <View style={styles.actionsRow}>
        <Button
          label="Replay Case"
          icon="refresh"
          variant="outline"
          onPress={onReplay}
          style={{ flex: 1 }}
        />
        <Button
          label="Another Case"
          icon="arrow-forward-circle"
          variant="secondary"
          onPress={onNextCase}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

function BreakdownRow({
  label,
  score,
  max,
  color,
  detail,
  delay,
}: {
  label: string;
  score: number;
  max: number;
  color: string;
  detail: string;
  delay: number;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <AppText variant="smallStrong">{label}</AppText>
        <AppText variant="smallStrong" color={colors.textSecondary}>
          {score}
          <AppText variant="caption" color={colors.textMuted}>
            /{max}
          </AppText>
        </AppText>
      </View>
      <AnimatedProgressBar value={max > 0 ? score / max : 0} color={color} height={9} delay={delay} style={{ marginTop: 6 }} />
      <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 5 }}>
        {detail}
      </AppText>
    </View>
  );
}

function RewardTile({
  icon,
  label,
  value,
  color,
  soft,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  color: string;
  soft: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.rewardTile, { backgroundColor: soft }]}>
      <Ionicons name={icon} size={16} color={color} />
      <AppText variant="caption" color={colors.textSecondary} style={{ marginLeft: 4 }}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" color={colors.text} style={{ marginLeft: spacing.xs }} numberOfLines={1}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  heroMain: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rewardsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rewardTile: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 38,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.md,
  },
  trophyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  indexBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
