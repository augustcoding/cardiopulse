import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, IconBadge } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { ClinicalCase } from '@/types/case';
import { haptics } from '@/utils/haptics';
import { shuffleWithSeed } from '@/utils/random';
import { SectionCard } from './SectionCard';

export interface DiagnosisStepProps {
  caseData: ClinicalCase;
  selectedDiagnosisId: string | null;
  selectedComorbidityIds: string[];
  onSelectDiagnosis: (id: string) => void;
  onToggleComorbidity: (id: string) => void;
}

export function DiagnosisStep({
  caseData,
  selectedDiagnosisId,
  selectedComorbidityIds,
  onSelectDiagnosis,
  onToggleComorbidity,
}: DiagnosisStepProps): React.JSX.Element {
  const { colors } = useTheme();

  const differentials = useMemo(
    () => shuffleWithSeed(caseData.differentials, `${caseData.id}:differentials`),
    [caseData.differentials, caseData.id],
  );
  const comorbidities = useMemo(
    () => shuffleWithSeed(caseData.comorbidities, `${caseData.id}:comorbidities`),
    [caseData.comorbidities, caseData.id],
  );

  return (
    <View style={{ gap: spacing.md }}>
      <Card tone="alt" style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconBadge name="help-circle-outline" size={36} iconSize={18} />
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <AppText variant="bodyStrong">What is the most likely primary diagnosis?</AppText>
          <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 2 }}>
            Commit to one diagnosis. Your choice is scored (40% of the total) and revealed in the summary.
          </AppText>
        </View>
      </Card>

      <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
        {differentials.map((d) => {
          const selected = d.id === selectedDiagnosisId;
          return (
            <Pressable
              key={d.id}
              onPress={() => {
                if (selected) return;
                haptics.press();
                onSelectDiagnosis(d.id);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={d.label}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: selected ? colors.primarySoft : colors.surface,
                  borderColor: selected ? colors.primary : colors.border,
                  borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={24}
                color={selected ? colors.primary : colors.textMuted}
                style={{ marginTop: 1 }}
              />
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <AppText variant="bodyStrong" color={selected ? colors.primarySoftText : colors.text}>
                  {d.label}
                </AppText>
                {d.sublabel ? (
                  <AppText variant="small" color={selected ? colors.primarySoftText : colors.textSecondary} style={{ marginTop: 2, opacity: selected ? 0.9 : 1 }}>
                    {d.sublabel}
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      {comorbidities.length > 0 ? (
        <SectionCard
          icon="git-compare-outline"
          title="Comorbidities & Secondary Findings"
          subtitle="Select all that apply — optional, but part of the diagnosis score"
        >
          <View style={{ gap: spacing.sm }} accessibilityRole="checkbox">
            {comorbidities.map((c) => {
              const selected = selectedComorbidityIds.includes(c.id);
              return (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    haptics.press();
                    onToggleComorbidity(c.id);
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={c.label}
                  style={({ pressed }) => [
                    styles.option,
                    {
                      backgroundColor: selected ? colors.accentSoft : colors.surfaceAlt,
                      borderColor: selected ? colors.accent : 'transparent',
                      borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name={selected ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={selected ? colors.accent : colors.textMuted}
                    style={{ marginTop: 1 }}
                  />
                  <View style={{ flex: 1, marginLeft: spacing.md }}>
                    <AppText variant="bodyStrong" color={selected ? colors.accentText : colors.text}>
                      {c.label}
                    </AppText>
                    {c.detail ? (
                      <AppText variant="small" color={selected ? colors.accentText : colors.textSecondary} style={{ marginTop: 2, opacity: selected ? 0.9 : 1 }}>
                        {c.detail}
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </SectionCard>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: radius.md,
    padding: spacing.md,
  },
});
