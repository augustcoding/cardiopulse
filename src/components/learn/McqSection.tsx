import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Chip, EmptyState, Pill, ProgressBar } from '@/components/ui';
import { SPECIALTY_META } from '@/data/specialties';
import { cardKey } from '@/engine/spacedRepetition';
import { useAllCases, useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { ClinicalCase, Mcq, Specialty } from '@/types/case';
import type { CaseRecord } from '@/types/progress';
import { haptics } from '@/utils/haptics';
import { shuffleWithSeed } from '@/utils/random';

type Scope = 'unlocked' | 'all';

interface DrillEntry {
  key: string;
  caseId: string;
  caseTitle: string;
  specialty: Specialty;
  mcq: Mcq;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function makeSeed(): string {
  return `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}

function buildMcqEntries(
  allCases: readonly ClinicalCase[],
  caseResults: Readonly<Record<string, CaseRecord>>,
  scope: Scope,
): DrillEntry[] {
  const out: DrillEntry[] = [];
  for (const c of allCases) {
    if (scope === 'unlocked' && (caseResults[c.id]?.attempts ?? 0) === 0) continue;
    for (const mcq of c.mcqs) {
      out.push({ key: cardKey(c.id, mcq.id), caseId: c.id, caseTitle: c.title, specialty: c.specialty, mcq });
    }
  }
  return out;
}

export function McqSection(): React.JSX.Element {
  const { colors } = useTheme();
  const allCases = useAllCases();
  const caseResults = useAppStore((s) => s.caseResults);
  const mcqStats = useAppStore((s) => s.mcqStats);
  const answerMcq = useAppStore((s) => s.answerMcq);

  const [scope, setScope] = useState<Scope>('unlocked');
  const [seed, setSeed] = useState<string>(() => makeSeed());
  const [session, setSession] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [sessionCorrect, setSessionCorrect] = useState(0);

  const entries = useMemo(() => buildMcqEntries(allCases, caseResults, scope), [allCases, caseResults, scope]);
  const entryByKey = useMemo(() => new Map(entries.map((e) => [e.key, e])), [entries]);

  // Derive the active queue cleanly when no session has been locked in yet (e.g., when cases newly unlock).
  const activeSession = useMemo(() => {
    if (session !== null && session.length > 0) {
      const valid = session.filter((k) => entryByKey.has(k));
      if (valid.length > 0) return valid;
    }
    return shuffleWithSeed(entries.map((e) => e.key), seed);
  }, [entries, entryByKey, seed, session]);

  const stats = useMemo(() => {
    let attempts = 0;
    let correct = 0;
    for (const s of Object.values(mcqStats)) {
      attempts += s.attempts;
      correct += s.correct;
    }
    return { attempts, correct, accuracy: attempts > 0 ? correct / attempts : 0 };
  }, [mcqStats]);

  const startDrill = (nextScope: Scope): void => {
    const nextSeed = makeSeed();
    const nextEntries = buildMcqEntries(allCases, caseResults, nextScope);
    const keys = shuffleWithSeed(nextEntries.map((e) => e.key), nextSeed);
    setScope(nextScope);
    setSeed(nextSeed);
    setSession(keys);
    setIndex(0);
    setSelected(null);
    setSessionCorrect(0);
  };

  const currentKey = activeSession[index];
  const current = currentKey !== undefined ? entryByKey.get(currentKey) : undefined;
  const finished = activeSession.length > 0 && index >= activeSession.length;
  const unlockedCaseCount = allCases.filter((c) => (caseResults[c.id]?.attempts ?? 0) > 0).length;

  const choose = (optionIndex: number): void => {
    if (!current || selected !== null) return;
    const isCorrect = optionIndex === current.mcq.correctIndex;
    // Lock in the shuffled order once the user answers the first question.
    if (session === null || session.length === 0) setSession(activeSession);
    setSelected(optionIndex);
    if (isCorrect) {
      setSessionCorrect((n) => n + 1);
      haptics.success();
    } else {
      haptics.error();
    }
    answerMcq(current.caseId, current.mcq.id, isCorrect);
  };

  const next = (): void => {
    setIndex((i) => i + 1);
    setSelected(null);
  };

  return (
    <View style={{ gap: spacing.md }}>
      {/* Accuracy header */}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <AppText variant="label" color={colors.textSecondary}>
              Overall MCQ accuracy
            </AppText>
            <AppText variant="title" style={{ marginTop: 2 }}>
              {stats.attempts > 0 ? `${Math.round(stats.accuracy * 100)}%` : '—'}
            </AppText>
            <AppText variant="small" color={colors.textSecondary}>
              {stats.attempts > 0 ? `${stats.correct} correct out of ${stats.attempts} answered` : 'Answer your first MCQ to start tracking accuracy.'}
            </AppText>
          </View>
          <View style={{ width: 74, alignItems: 'center' }}>
            <Ionicons name="help-circle-outline" size={30} color={colors.accent} />
            <AppText variant="caption" color={colors.textMuted} style={{ marginTop: 2 }}>
              {allCases.reduce((acc, c) => acc + c.mcqs.length, 0)} MCQs
            </AppText>
          </View>
        </View>
        <ProgressBar value={stats.accuracy} color={colors.accent} height={7} style={{ marginTop: spacing.md }} />
        <View style={{ flexDirection: 'row', gap: spacing.xs + 2, marginTop: spacing.md }}>
          <Chip
            label={`Unlocked cases (${unlockedCaseCount})`}
            selected={scope === 'unlocked'}
            onPress={() => startDrill('unlocked')}
          />
          <Chip label="All cases" selected={scope === 'all'} onPress={() => startDrill('all')} />
        </View>
      </Card>

      {entries.length === 0 ? (
        <Card tone="alt">
          <EmptyState
            icon="help-circle-outline"
            title="No MCQs unlocked yet"
            message="Finish a case to unlock its post-case MCQs here, or switch the scope to All cases to practise across the entire case bank."
            actionLabel="Practise all cases"
            actionIcon="layers-outline"
            onAction={() => startDrill('all')}
          />
        </Card>
      ) : activeSession.length === 0 || finished || !current ? (
        <Card>
          <View style={{ alignItems: 'center', paddingVertical: spacing.lg }}>
            <View style={[styles.resultIcon, { backgroundColor: activeSession.length > 0 && sessionCorrect >= Math.ceil(activeSession.length / 2) ? colors.successSoft : colors.accentSoft }]}>
              <Ionicons
                name={activeSession.length === 0 ? 'help-circle-outline' : sessionCorrect === activeSession.length ? 'trophy-outline' : 'school-outline'}
                size={30}
                color={activeSession.length > 0 && sessionCorrect >= Math.ceil(activeSession.length / 2) ? colors.success : colors.accent}
              />
            </View>
            <AppText variant="heading" style={{ marginTop: spacing.md }}>
              {activeSession.length === 0 ? 'Start a drill' : 'Drill complete'}
            </AppText>
            {activeSession.length > 0 ? (
              <>
                <AppText variant="title" color={colors.primary} style={{ marginTop: spacing.sm }}>
                  {sessionCorrect}/{activeSession.length}
                </AppText>
                <AppText variant="small" color={colors.textSecondary} align="center" style={{ marginTop: 4, maxWidth: 280 }}>
                  {sessionCorrect === activeSession.length
                    ? 'Perfect drill — you nailed every concept.'
                    : sessionCorrect >= Math.ceil(activeSession.length / 2)
                      ? 'Nice work. Review the rationales of the ones you missed.'
                      : 'Keep going — every rationale read is a concept learned.'}
                </AppText>
              </>
            ) : (
              <AppText variant="small" color={colors.textSecondary} align="center" style={{ marginTop: 4, maxWidth: 280 }}>
                {scope === 'unlocked'
                  ? 'Questions are drawn from cases you have completed.'
                  : 'Questions are drawn from every case in the bank.'}
              </AppText>
            )}
            <Button
              label="New Drill"
              icon="refresh"
              onPress={() => startDrill(scope)}
              fullWidth={false}
              style={{ marginTop: spacing.lg }}
            />
          </View>
        </Card>
      ) : (
        <View style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="smallStrong">
              Question {Math.min(index + 1, activeSession.length)} of {activeSession.length}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {sessionCorrect} correct so far
            </AppText>
          </View>
          <ProgressBar value={activeSession.length > 0 ? index / activeSession.length : 0} color={colors.accent} height={6} />

          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <Pill
                label={current.specialty}
                color={SPECIALTY_META[current.specialty].color}
                soft={SPECIALTY_META[current.specialty].soft}
              />
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
                {current.caseTitle}
              </AppText>
            </View>
            <AppText variant="subheading" style={{ marginTop: spacing.md }}>
              {current.mcq.question}
            </AppText>

            <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
              {current.mcq.options.map((opt, optIndex) => {
                const isAnswered = selected !== null;
                const isRight = optIndex === current.mcq.correctIndex;
                const isPicked = selected === optIndex;

                let bg = colors.surfaceAlt;
                let border = 'transparent';
                let fg = colors.text;
                if (isAnswered) {
                  if (isRight) {
                    bg = colors.successSoft;
                    border = colors.success;
                    fg = colors.successText;
                  } else if (isPicked) {
                    bg = colors.dangerSoft;
                    border = colors.danger;
                    fg = colors.dangerText;
                  } else {
                    fg = colors.textMuted;
                  }
                }

                return (
                  <Pressable
                    key={`${current.key}-${optIndex}`}
                    onPress={() => choose(optIndex)}
                    disabled={isAnswered}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: isAnswered, selected: isPicked }}
                    accessibilityLabel={`Option ${LETTERS[optIndex] ?? ''}: ${opt}`}
                    style={({ pressed }) => [
                      styles.option,
                      {
                        backgroundColor: bg,
                        borderColor: border,
                        borderWidth: isAnswered && (isRight || isPicked) ? 1.5 : StyleSheet.hairlineWidth,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.letter,
                        { backgroundColor: isAnswered && isRight ? colors.success : isAnswered && isPicked ? colors.danger : colors.surface },
                      ]}
                    >
                      {isAnswered && isRight ? (
                        <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                      ) : isAnswered && isPicked ? (
                        <Ionicons name="close" size={14} color="#FFFFFF" />
                      ) : (
                        <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '800' }}>
                          {LETTERS[optIndex] ?? '?'}
                        </AppText>
                      )}
                    </View>
                    <AppText variant="small" color={fg} style={{ flex: 1, marginLeft: spacing.sm, fontWeight: isAnswered && isRight ? '700' : '500' }}>
                      {opt}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            {selected !== null ? (
              <View
                style={[
                  styles.rationale,
                  { backgroundColor: selected === current.mcq.correctIndex ? colors.successSoft : colors.warningSoft },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                  <Ionicons
                    name={selected === current.mcq.correctIndex ? 'checkmark-circle' : 'information-circle'}
                    size={16}
                    color={selected === current.mcq.correctIndex ? colors.success : colors.warning}
                  />
                  <AppText
                    variant="smallStrong"
                    color={selected === current.mcq.correctIndex ? colors.successText : colors.warningText}
                    style={{ marginLeft: 5 }}
                  >
                    {selected === current.mcq.correctIndex
                      ? 'Correct'
                      : `Not quite — the answer is ${LETTERS[current.mcq.correctIndex] ?? ''}`}
                  </AppText>
                </View>
                <AppText variant="small" color={selected === current.mcq.correctIndex ? colors.successText : colors.warningText}>
                  {current.mcq.rationale}
                </AppText>
              </View>
            ) : null}
          </Card>

          {selected !== null ? (
            <Button
              label={index + 1 >= activeSession.length ? 'See Drill Results' : 'Next Question'}
              iconRight="arrow-forward"
              onPress={next}
            />
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  letter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rationale: {
    marginTop: spacing.md,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  resultIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
