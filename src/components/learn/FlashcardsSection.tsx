import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { FlipCard } from '@/components/FlipCard';
import { AppText, Button, Card, Chip, EmptyState, Pill } from '@/components/ui';
import { SEED_CASES, flattenCases } from '@/data/seedCases';
import { SPECIALTY_META } from '@/data/specialties';
import { cardKey, formatIntervalLabel, intervalForRating, isDue, newCardProgress, sortDeck } from '@/engine/spacedRepetition';
import { useAppStore } from '@/store/useAppStore';
import { SPECIALTIES, type Flashcard, type Specialty } from '@/types/case';
import type { CardProgress, ReviewRating } from '@/types/progress';
import { useTheme } from '@/theme/ThemeProvider';
import { spacing } from '@/theme/tokens';
import { formatShortDate } from '@/utils/date';
import { haptics } from '@/utils/haptics';
import { useToday } from '@/utils/useToday';

interface UnlockedCard {
  key: string;
  caseId: string;
  caseTitle: string;
  specialty: Specialty;
  card: Flashcard;
  progress: CardProgress;
}

function buildEligible(cards: UnlockedCard[], dueOnly: boolean, specialty: 'all' | Specialty, today: string): string[] {
  const filtered = cards.filter(
    (c) => (specialty === 'all' || c.specialty === specialty) && (!dueOnly || isDue(c.progress, today)),
  );
  return sortDeck(filtered.map((c) => c.progress), today).map((p) => p.key);
}

/**
 * Flashcard deck with local spaced repetition.
 * The study queue is derived during render from explicit session state:
 *   queue    – the remaining cards of the running session ([] until the first rating)
 *   finished – a session ran to completion (shows the "all caught up" screen)
 */
export function FlashcardsSection(): React.JSX.Element {
  const { colors } = useTheme();
  const router = useRouter();
  const today = useToday();

  const customCases = useAppStore((s) => s.customCases);
  const caseResults = useAppStore((s) => s.caseResults);
  const cardProgress = useAppStore((s) => s.cardProgress);
  const reviewCard = useAppStore((s) => s.reviewCard);

  const [dueOnly, setDueOnly] = useState(true);
  const [specialty, setSpecialty] = useState<'all' | Specialty>('all');
  const [queue, setQueue] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState(0);

  const allCases = useMemo(() => flattenCases([...SEED_CASES, ...customCases]), [customCases]);

  // Cards unlock as soon as their case has been completed at least once.
  const unlocked = useMemo<UnlockedCard[]>(() => {
    const out: UnlockedCard[] = [];
    for (const c of allCases) {
      if ((caseResults[c.id]?.attempts ?? 0) === 0) continue;
      for (const fc of c.flashcards) {
        const key = cardKey(c.id, fc.id);
        const progress = cardProgress[key] ?? newCardProgress(c.id, fc.id, today);
        out.push({ key, caseId: c.id, caseTitle: c.title, specialty: c.specialty, card: fc, progress });
      }
    }
    return out;
  }, [allCases, cardProgress, caseResults, today]);

  const unlockedByKey = useMemo(() => new Map(unlocked.map((c) => [c.key, c])), [unlocked]);

  const eligibleKeys = useMemo(
    () => buildEligible(unlocked, dueOnly, specialty, today),
    [dueOnly, specialty, today, unlocked],
  );
  const eligibleSet = useMemo(() => new Set(eligibleKeys), [eligibleKeys]);

  // ---------------------------------------------------------------- derive the active session
  let effectiveQueue: string[];
  let reviewedThisSession: number;

  if (finished) {
    effectiveQueue = [];
    reviewedThisSession = sessionReviewed;
  } else if (queue.length === 0) {
    // Fresh session derived directly from the current deck + filters.
    effectiveQueue = eligibleKeys;
    reviewedThisSession = 0;
  } else {
    const stillValid = queue.filter((k) => unlockedByKey.has(k) && eligibleSet.has(k));
    if (stillValid.length === 0) {
      effectiveQueue = eligibleKeys;
      reviewedThisSession = 0;
    } else {
      effectiveQueue = stillValid;
      reviewedThisSession = sessionReviewed;
    }
  }

  const currentKey = effectiveQueue[0];
  const current = currentKey !== undefined ? unlockedByKey.get(currentKey) : undefined;

  const dueCount = useMemo(() => unlocked.filter((c) => isDue(c.progress, today)).length, [today, unlocked]);
  const nextDueLabel = useMemo(() => {
    const upcoming = unlocked
      .map((c) => c.progress.dueDate)
      .filter((d) => d > today)
      .sort();
    return upcoming[0] !== undefined ? formatShortDate(upcoming[0]) : null;
  }, [today, unlocked]);

  const unlockedSpecialties = useMemo(() => SPECIALTIES.filter((s) => unlocked.some((c) => c.specialty === s)), [unlocked]);

  // ---------------------------------------------------------------- handlers
  const restartDeck = (nextDueOnly: boolean, nextSpecialty: 'all' | Specialty): void => {
    setDueOnly(nextDueOnly);
    setSpecialty(nextSpecialty);
    setQueue([]);
    setFinished(false);
    setRevealed(false);
    setSessionReviewed(0);
  };

  const handleRate = (rating: ReviewRating): void => {
    if (!current) return;
    const rest = effectiveQueue.slice(1);

    reviewCard(current.caseId, current.card.id, rating, new Date());
    if (rating === 'again') haptics.warning();
    else haptics.success();

    setSessionReviewed(reviewedThisSession + 1);
    setRevealed(false);

    if (rating === 'again') {
      // Failed cards come back at the end of this session.
      setQueue([...rest, current.key]);
    } else if (rest.length === 0) {
      setQueue([]);
      setFinished(true);
    } else {
      setQueue(rest);
    }
  };

  const sessionTotal = reviewedThisSession + effectiveQueue.length;
  const sessionPosition = Math.min(reviewedThisSession + 1, Math.max(sessionTotal, 1));

  const againLabel = current ? formatIntervalLabel(intervalForRating(current.progress, 'again')) : '';
  const goodLabel = current ? formatIntervalLabel(intervalForRating(current.progress, 'good')) : '';
  const easyLabel = current ? formatIntervalLabel(intervalForRating(current.progress, 'easy')) : '';

  return (
    <View style={{ gap: spacing.md }}>
      {/* Stats */}
      <Card tone="alt" style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <AppText variant="label" color={colors.textSecondary}>
            Due for review
          </AppText>
          <AppText variant="heading" color={dueCount > 0 ? colors.primary : colors.text}>
            {dueCount}
          </AppText>
        </View>
        <View style={[styles.vDivider, { backgroundColor: colors.border }]} />
        <View style={{ flex: 1, paddingLeft: spacing.md }}>
          <AppText variant="label" color={colors.textSecondary}>
            Unlocked
          </AppText>
          <AppText variant="heading">{unlocked.length}</AppText>
        </View>
        <View style={[styles.vDivider, { backgroundColor: colors.border }]} />
        <View style={{ flex: 1, paddingLeft: spacing.md }}>
          <AppText variant="label" color={colors.textSecondary}>
            This session
          </AppText>
          <AppText variant="heading">{reviewedThisSession}</AppText>
        </View>
      </Card>

      {unlocked.length === 0 ? (
        <Card tone="alt">
          <EmptyState
            icon="albums-outline"
            title="No flashcards yet"
            message="Complete any clinical case to unlock its flashcards here. They will be scheduled with local spaced repetition (Again / Good / Easy)."
            actionLabel="Browse cases"
            actionIcon="layers-outline"
            onAction={() => router.push('/(tabs)/mastery')}
          />
        </Card>
      ) : (
        <>
          {/* Mode + specialty filters */}
          <View style={{ flexDirection: 'row', gap: spacing.xs + 2 }}>
            <Chip label="Due for review" icon="time-outline" selected={dueOnly} onPress={() => restartDeck(true, specialty)} />
            <Chip label="All unlocked" icon="layers-outline" selected={!dueOnly} onPress={() => restartDeck(false, specialty)} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs + 2, paddingRight: spacing.md }}>
            <Chip label="All specialties" selected={specialty === 'all'} onPress={() => restartDeck(dueOnly, 'all')} />
            {unlockedSpecialties.map((s) => (
              <Chip key={s} label={s} selected={specialty === s} onPress={() => restartDeck(dueOnly, s)} />
            ))}
          </ScrollView>

          {!current ? (
            <Card tone="alt">
              <View style={{ alignItems: 'center', paddingVertical: spacing.lg }}>
                <View style={[styles.doneIcon, { backgroundColor: colors.successSoft }]}>
                  <Ionicons name="checkmark-done-outline" size={28} color={colors.success} />
                </View>
                <AppText variant="subheading" style={{ marginTop: spacing.md }}>
                  {finished ? 'Session complete!' : 'All caught up!'}
                </AppText>
                <AppText variant="small" color={colors.textSecondary} align="center" style={{ marginTop: 4, maxWidth: 290 }}>
                  {finished
                    ? `You reviewed ${reviewedThisSession} ${reviewedThisSession === 1 ? 'card' : 'cards'} in this session.${dueCount > 0 ? ` ${dueCount} ${dueCount === 1 ? 'card is' : 'cards are'} still due today.` : ''}`
                    : dueOnly
                      ? nextDueLabel
                        ? `No cards are due right now. Your next review is ${nextDueLabel}. Want to get ahead? Study all unlocked cards.`
                        : 'No cards are due right now. Switch to "All unlocked" to study ahead.'
                      : 'No unlocked cards match this filter. Try another specialty.'}
                </AppText>
                <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg }}>
                  {dueOnly && !finished ? (
                    <Button
                      label="Study ahead"
                      icon="play"
                      size="sm"
                      fullWidth={false}
                      onPress={() => restartDeck(false, specialty)}
                    />
                  ) : (
                    <Button
                      label="Check for cards"
                      icon="refresh"
                      size="sm"
                      fullWidth={false}
                      onPress={() => restartDeck(dueOnly, specialty)}
                    />
                  )}
                  {finished ? (
                    <Button
                      label="Study ahead"
                      icon="layers-outline"
                      variant="outline"
                      size="sm"
                      fullWidth={false}
                      onPress={() => restartDeck(false, specialty)}
                    />
                  ) : null}
                </View>
              </View>
            </Card>
          ) : (
            <View style={{ gap: spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flex: 1, marginRight: spacing.sm }}>
                  <AppText variant="bodyStrong" numberOfLines={1}>
                    {current.caseTitle}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    {current.specialty} ·{' '}
                    {current.progress.lastReviewedAt === null
                      ? 'New card'
                      : current.progress.lastRating === 'again'
                        ? 'Repeating until you get it'
                        : `Last rated ${current.progress.lastRating ?? 'good'}`}
                  </AppText>
                </View>
                <Pill label={`Card ${sessionPosition} of ${sessionTotal}`} tone="primary" icon="albums-outline" />
              </View>

              <FlipCard
                key={current.key}
                front={current.card.front}
                back={current.card.back}
                revealed={revealed}
                onToggle={() => setRevealed((v) => !v)}
                frontLabel={`Question · ${SPECIALTY_META[current.specialty].id}`}
                accent={SPECIALTY_META[current.specialty].color}
                accentSoft={SPECIALTY_META[current.specialty].soft}
                height={232}
              />

              {!revealed ? (
                <Button label="Show Answer" icon="eye-outline" onPress={() => setRevealed(true)} />
              ) : (
                <View>
                  <AppText variant="label" color={colors.textSecondary} align="center" style={{ marginBottom: spacing.sm }}>
                    How well did you recall it?
                  </AppText>
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <View style={{ flex: 1, alignItems: 'center' }}>
                      <Button label="Again" variant="outline" size="sm" onPress={() => handleRate('again')} haptic={false} style={{ alignSelf: 'stretch' }} />
                      <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 5 }}>
                        {againLabel}
                      </AppText>
                    </View>
                    <View style={{ flex: 1, alignItems: 'center' }}>
                      <Button label="Good" variant="primary" size="sm" onPress={() => handleRate('good')} haptic={false} style={{ alignSelf: 'stretch' }} />
                      <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 5 }}>
                        {goodLabel}
                      </AppText>
                    </View>
                    <View style={{ flex: 1, alignItems: 'center' }}>
                      <Button label="Easy" variant="secondary" size="sm" onPress={() => handleRate('easy')} haptic={false} style={{ alignSelf: 'stretch' }} />
                      <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 5 }}>
                        {easyLabel}
                      </AppText>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: spacing.md }}>
                    <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />
                    <AppText variant="caption" color={colors.textMuted} style={{ marginLeft: 4 }}>
                      Again cards return at the end of this session.
                    </AppText>
                  </View>
                </View>
              )}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  vDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  doneIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
