import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, IconBadge, Pill, type IoniconName, type PillTone } from '@/components/ui';
import { resolveClinicalImageSource } from '@/data/clinicalImages';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, spacing } from '@/theme/tokens';
import type { ClinicalCase, InvestigationImage } from '@/types/case';
import type { CaseResult, ComorbidityOutcome, ManagementOutcome, TestOutcome } from '@/types/progress';
import { haptics } from '@/utils/haptics';
import { ClinicalImageModal } from './ClinicalImageViewer';

interface FeedbackVisual {
  icon: IoniconName;
  tone: PillTone;
  tag: string;
}

function managementVisual(o: ManagementOutcome): FeedbackVisual {
  if (o.value === 'essential') {
    return o.selected
      ? { icon: 'checkmark-circle', tone: 'success', tag: 'Essential · done' }
      : { icon: 'alert-circle', tone: 'danger', tag: 'Missed essential' };
  }
  if (o.value === 'helpful') {
    return o.selected ? { icon: 'checkmark-circle', tone: 'success', tag: 'Helpful · done' } : { icon: 'ellipse-outline', tone: 'neutral', tag: 'Helpful · skipped' };
  }
  if (o.value === 'unnecessary') {
    return o.selected ? { icon: 'alert-circle', tone: 'unnecessary', tag: 'Unnecessary' } : { icon: 'checkmark-circle-outline', tone: 'neutral', tag: 'Correctly avoided' };
  }
  return o.selected ? { icon: 'close-circle', tone: 'danger', tag: 'Harmful · selected' } : { icon: 'shield-checkmark-outline', tone: 'success', tag: 'Harmful · avoided' };
}

function testVisual(t: TestOutcome): FeedbackVisual {
  if (t.value === 'essential') {
    return t.ordered ? { icon: 'checkmark-circle', tone: 'success', tag: 'Essential · ordered' } : { icon: 'alert-circle', tone: 'danger', tag: 'Missed essential' };
  }
  if (t.value === 'helpful') {
    return t.ordered ? { icon: 'checkmark-circle', tone: 'success', tag: 'Helpful · ordered' } : { icon: 'ellipse-outline', tone: 'neutral', tag: 'Helpful · skipped' };
  }
  if (t.value === 'unnecessary') {
    return t.ordered ? { icon: 'alert-circle', tone: 'unnecessary', tag: 'Unnecessary · ordered' } : { icon: 'checkmark-circle-outline', tone: 'neutral', tag: 'Unnecessary · avoided' };
  }
  return t.ordered ? { icon: 'close-circle', tone: 'danger', tag: 'Harmful · ordered' } : { icon: 'shield-checkmark-outline', tone: 'success', tag: 'Harmful · avoided' };
}

const TEST_PRIORITY: Record<string, number> = {
  'Essential · missed': 0,
  'Harmful · ordered': 1,
  'Unnecessary · ordered': 2,
  'Essential · ordered': 3,
  'Helpful · ordered': 4,
  'Helpful · skipped': 5,
  'Harmful · avoided': 6,
  'Unnecessary · avoided': 7,
};

function toneColor(tone: PillTone, colors: ReturnType<typeof useTheme>['colors']): string {
  switch (tone) {
    case 'success':
      return colors.success;
    case 'danger':
      return colors.danger;
    case 'unnecessary':
      return colors.unnecessary;
    case 'warning':
      return colors.warning;
    case 'primary':
      return colors.primary;
    default:
      return colors.textMuted;
  }
}

function FeedbackRow({
  title,
  subtitle,
  visual,
  rationale,
  image,
  onInspectImage,
}: {
  title: string;
  subtitle?: string;
  visual: FeedbackVisual;
  rationale: string;
  image?: InvestigationImage;
  onInspectImage?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const color = toneColor(visual.tone, colors);
  const thumbSource = image ? resolveClinicalImageSource(image) : null;

  return (
    <View style={[styles.row, { backgroundColor: colors.surfaceAlt }]}>
      <View style={styles.rowHeader}>
        <Ionicons name={visual.icon} size={19} color={color} style={{ marginTop: 1 }} />
        <View style={{ flex: 1, marginLeft: spacing.sm }}>
          <AppText variant="bodyStrong">{title}</AppText>
          {subtitle ? (
            <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 1 }}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </View>
      <View style={{ marginTop: spacing.xs, marginLeft: 27 }}>
        <Pill label={visual.tag} tone={visual.tone} />
        {image && thumbSource && onInspectImage ? (
          <Pressable
            onPress={() => {
              haptics.tap();
              onInspectImage();
            }}
            style={({ pressed }) => [
              styles.thumbRow,
              { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Image source={thumbSource} resizeMode="cover" style={styles.thumbImg} />
            <View style={{ flex: 1, marginLeft: spacing.sm }}>
              <AppText variant="smallStrong" color={colors.primary}>
                Inspect {image.modality} film
              </AppText>
              <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
                {image.view ?? image.attribution}
              </AppText>
            </View>
            <Ionicons name="expand-outline" size={16} color={colors.primary} />
          </Pressable>
        ) : null}
        <AppText variant="small" color={colors.textSecondary} style={{ marginTop: 6 }}>
          {rationale}
        </AppText>
      </View>
    </View>
  );
}

export interface SummaryExplanationProps {
  caseData: ClinicalCase;
  result: CaseResult;
}

export function SummaryExplanation({ caseData, result }: SummaryExplanationProps): React.JSX.Element {
  const { colors } = useTheme();
  const { breakdown } = result;
  const [inspecting, setInspecting] = useState<{ title: string; image: InvestigationImage; report: string } | null>(null);

  const selectedDxLabel = caseData.differentials.find((d) => d.id === breakdown.diagnosis.selectedDiagnosisId)?.label ?? 'No diagnosis selected';
  const correctDxLabel = caseData.differentials.find((d) => d.id === caseData.correctDiagnosisId)?.label ?? '';

  const sortedTests = [...result.testOutcomes].sort((a, b) => {
    const pa = TEST_PRIORITY[testVisual(a).tag] ?? 9;
    const pb = TEST_PRIORITY[testVisual(b).tag] ?? 9;
    return pa - pb;
  });

  const comorb = result.comorbidityOutcomes;

  return (
    <View style={{ gap: spacing.md }}>
      {/* Verdict */}
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <IconBadge
            name={breakdown.diagnosis.primaryCorrect ? 'checkmark-circle' : 'close-circle'}
            color={breakdown.diagnosis.primaryCorrect ? colors.success : colors.danger}
            soft={breakdown.diagnosis.primaryCorrect ? colors.successSoft : colors.dangerSoft}
            size={40}
            iconSize={22}
          />
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <AppText variant="label" color={colors.textSecondary}>
              Correct diagnosis
            </AppText>
            <AppText variant="bodyStrong" style={{ marginTop: 1 }}>
              {correctDxLabel}
            </AppText>
          </View>
        </View>
        <View style={[styles.yourAnswer, { backgroundColor: colors.surfaceAlt }]}>
          <AppText variant="label" color={colors.textSecondary}>
            Your answer
          </AppText>
          <AppText
            variant="bodyStrong"
            color={breakdown.diagnosis.primaryCorrect ? colors.success : colors.danger}
            style={{ marginTop: 2 }}
          >
            {selectedDxLabel}
          </AppText>
        </View>
        <AppText variant="body" color={colors.textSecondary} style={{ marginTop: spacing.md }}>
          {caseData.explanation}
        </AppText>
      </Card>

      {/* Management review */}
      <View>
        <AppText variant="subheading" style={{ marginBottom: spacing.xs }}>
          Management review
        </AppText>
        <AppText variant="small" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
          {breakdown.management.essentialSelected}/{breakdown.management.essentialTotal} essential actions ·{' '}
          {breakdown.management.helpfulSelected}/{breakdown.management.helpfulTotal} helpful
          {breakdown.management.harmfulSelected > 0 ? ` · ${breakdown.management.harmfulSelected} harmful selected` : ''}
          {breakdown.management.unnecessarySelected > 0 ? ` · ${breakdown.management.unnecessarySelected} unnecessary` : ''}
        </AppText>
        <View style={{ gap: spacing.sm }}>
          {result.managementOutcomes.map((o) => (
            <FeedbackRow key={o.id} title={o.label} subtitle={o.detail} visual={managementVisual(o)} rationale={o.rationale} />
          ))}
        </View>
      </View>

      {/* Test-by-test stewardship */}
      <View>
        <AppText variant="subheading" style={{ marginBottom: spacing.xs }}>
          Investigation review
        </AppText>
        <AppText variant="small" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
          {breakdown.stewardship.essentialOrdered}/{breakdown.stewardship.essentialTotal} essential ordered ·{' '}
          {breakdown.stewardship.helpfulOrdered}/{breakdown.stewardship.helpfulTotal} helpful ·{' '}
          {breakdown.stewardship.unnecessaryOrdered} unnecessary · {breakdown.stewardship.harmfulOrdered} harmful
          {breakdown.zeroOverTesting ? ' · zero over-testing!' : ''}
        </AppText>
        <View style={{ gap: spacing.sm }}>
          {sortedTests.map((t) => (
            <FeedbackRow
              key={t.id}
              title={t.name}
              subtitle={`${t.category} · ${t.result}`}
              visual={testVisual(t)}
              rationale={t.rationale}
              {...(t.image
                ? {
                    image: t.image,
                    onInspectImage: () => setInspecting({ title: t.name, image: t.image!, report: t.result }),
                  }
                : {})}
            />
          ))}
        </View>
      </View>

      {/* Secondary findings */}
      {comorb.length > 0 ? (
        <View>
          <AppText variant="subheading" style={{ marginBottom: spacing.xs }}>
            Comorbidities & secondary findings
          </AppText>
          <AppText variant="small" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
            {breakdown.diagnosis.correctComorbiditiesSelected}/{breakdown.diagnosis.correctComorbiditiesTotal} correct
            {breakdown.diagnosis.incorrectComorbiditiesSelected > 0
              ? ` · ${breakdown.diagnosis.incorrectComorbiditiesSelected} incorrect selected`
              : ''}
          </AppText>
          <View style={{ gap: spacing.sm }}>
            {comorb.map((c: ComorbidityOutcome) => {
              const visual: FeedbackVisual = c.correct
                ? c.selected
                  ? { icon: 'checkmark-circle', tone: 'success', tag: 'Correct · selected' }
                  : { icon: 'alert-circle', tone: 'danger', tag: 'Correct · missed' }
                : c.selected
                  ? { icon: 'close-circle', tone: 'danger', tag: 'Incorrect · selected' }
                  : { icon: 'checkmark-circle-outline', tone: 'neutral', tag: 'Incorrect · correctly excluded' };
              return <FeedbackRow key={c.id} title={c.label} subtitle={c.detail} visual={visual} rationale={c.rationale} />;
            })}
          </View>
        </View>
      ) : null}

      <ClinicalImageModal
        visible={inspecting !== null}
        image={inspecting?.image ?? null}
        title={inspecting?.title ?? ''}
        report={inspecting?.report}
        reportRevealed
        onClose={() => setInspecting(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    borderRadius: radius.md,
    padding: spacing.md,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  yourAnswer: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  thumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    padding: spacing.xs + 2,
    paddingRight: spacing.md,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  thumbImg: {
    width: 60,
    height: 44,
    borderRadius: 6,
    backgroundColor: '#05080F',
  },
});
