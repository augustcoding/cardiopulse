import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, Pill } from '@/components/ui';
import { useAppStore } from '@/store/useAppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { Mcq } from '@/types/case';
import { haptics } from '@/utils/haptics';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export interface SummaryMcqsProps {
  caseId: string;
  mcqs: Mcq[];
}

/** Post-case MCQs with instant rationale; every first answer is recorded in the store. */
export function SummaryMcqs({ caseId, mcqs }: SummaryMcqsProps): React.JSX.Element {
  const { colors } = useTheme();
  const answerMcq = useAppStore((s) => s.answerMcq);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const answeredCount = mcqs.filter((m) => answers[m.id] !== undefined).length;
  const correctCount = mcqs.filter((m) => answers[m.id] === m.correctIndex).length;

  const choose = (mcq: Mcq, index: number): void => {
    if (answers[mcq.id] !== undefined) return;
    const isCorrect = index === mcq.correctIndex;
    setAnswers((prev) => ({ ...prev, [mcq.id]: index }));
    answerMcq(caseId, mcq.id, isCorrect);
    if (isCorrect) haptics.success();
    else haptics.error();
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Card tone="alt" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">Test your core concepts</AppText>
          <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2 }}>
            {answeredCount === 0
              ? `${mcqs.length} quick questions with instant rationale.`
              : `${answeredCount}/${mcqs.length} answered · ${correctCount} correct`}
          </AppText>
        </View>
        {answeredCount === mcqs.length ? (
          <Pill
            label={correctCount === mcqs.length ? 'Perfect' : `${correctCount}/${mcqs.length}`}
            tone={correctCount === mcqs.length ? 'success' : correctCount >= Math.ceil(mcqs.length / 2) ? 'primary' : 'warning'}
            icon="school-outline"
            size="md"
          />
        ) : null}
      </Card>

      {mcqs.map((mcq, qIndex) => {
        const picked = answers[mcq.id];
        const isAnswered = picked !== undefined;
        const isCorrect = picked === mcq.correctIndex;

        return (
          <Card key={mcq.id}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View style={[styles.qBadge, { backgroundColor: colors.accentSoft }]}>
                <AppText variant="caption" color={colors.accentText} style={{ fontWeight: '800' }}>
                  Q{qIndex + 1}
                </AppText>
              </View>
              <AppText variant="bodyStrong" style={{ flex: 1, marginLeft: spacing.sm }}>
                {mcq.question}
              </AppText>
            </View>

            <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
              {mcq.options.map((opt, optIndex) => {
                const isRight = optIndex === mcq.correctIndex;
                const isPicked = picked === optIndex;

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
                    key={`${mcq.id}-${optIndex}`}
                    onPress={() => choose(mcq, optIndex)}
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

            {isAnswered ? (
              <View
                style={[
                  styles.rationale,
                  { backgroundColor: isCorrect ? colors.successSoft : colors.warningSoft },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                  <Ionicons
                    name={isCorrect ? 'checkmark-circle' : 'information-circle'}
                    size={16}
                    color={isCorrect ? colors.success : colors.warning}
                  />
                  <AppText variant="smallStrong" color={isCorrect ? colors.successText : colors.warningText} style={{ marginLeft: 5 }}>
                    {isCorrect ? 'Correct' : `Not quite — the answer is ${LETTERS[mcq.correctIndex] ?? ''}`}
                  </AppText>
                </View>
                <AppText variant="small" color={isCorrect ? colors.successText : colors.warningText}>
                  {mcq.rationale}
                </AppText>
              </View>
            ) : null}
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  qBadge: {
    paddingHorizontal: 8,
    height: 24,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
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
});
