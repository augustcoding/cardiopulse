import type { ClinicalCase } from '@/types/case';
import type { CaseConsultContext, CaseConsultStep, VisibleOrderedResult } from '@/types/chat';
import type { CaseResult } from '@/types/progress';

export const CASE_STEP_NAMES: Record<CaseConsultStep, string> = {
  1: 'Patient Brief',
  2: 'Order Investigations',
  3: 'Diagnosis',
  4: 'Management',
  5: 'Score & Review',
};

export type CaseQuickPromptIcon =
  | 'git-branch-outline'
  | 'alert-circle-outline'
  | 'compass-outline'
  | 'analytics-outline'
  | 'flask-outline'
  | 'layers-outline'
  | 'clipboard-outline'
  | 'medkit-outline'
  | 'shield-checkmark-outline'
  | 'warning-outline'
  | 'book-outline'
  | 'pulse-outline';

export interface CaseQuickPrompt {
  icon: CaseQuickPromptIcon;
  tag: string;
  prompt: string;
}

export interface BuildCaseConsultContextParams {
  caseData: ClinicalCase;
  step: CaseConsultStep;
  orderedIds: readonly string[];
  revealedReports: Readonly<Record<string, boolean>>;
  selectedDiagnosisId: string | null;
  selectedComorbidityIds: readonly string[];
  selectedManagementIds: readonly string[];
  result: CaseResult | null;
}

/**
 * Builds a strictly spoiler-safe context snapshot for Pulse Consult based on
 * the learner's current step, ordered tests, and revealed imaging reports.
 * Pure TypeScript (no React Native imports) so Node/tsx self-tests can verify it.
 */
export function buildCaseConsultContext({
  caseData,
  step,
  orderedIds,
  revealedReports,
  selectedDiagnosisId,
  selectedComorbidityIds,
  selectedManagementIds,
  result,
}: BuildCaseConsultContextParams): CaseConsultContext {
  const stage: 'active' | 'review' = step === 5 && result !== null ? 'review' : 'active';

  const excludeCaseIds: string[] =
    stage === 'active'
      ? Array.from(
          new Set([
            caseData.id,
            ...(caseData.parentCaseId ? [caseData.parentCaseId] : []),
            ...(caseData.followUp ? [caseData.followUp.id] : []),
          ]),
        )
      : [];

  const { brief } = caseData;
  const vitals = brief.vitals.map((v) => `${v.label}: ${v.value}${v.unit ? ` ${v.unit}` : ''}`);
  const examFindings = brief.examFindings.map((f) => `${f.system}: ${f.finding}`);
  const abnormalExamFindings = brief.examFindings
    .filter((f) => f.abnormal)
    .map((f) => `${f.system}: ${f.finding}`);

  const invById = new Map(caseData.investigations.map((inv) => [inv.id, inv]));
  const orderedResults: VisibleOrderedResult[] = [];
  for (const id of orderedIds) {
    const inv = invById.get(id);
    if (!inv) continue;
    const isHiddenImageReport =
      stage === 'active' &&
      Boolean(inv.image) &&
      inv.image?.hideReportInitially !== false &&
      revealedReports[inv.id] !== true;

    if (isHiddenImageReport) {
      orderedResults.push({
        id: inv.id,
        name: inv.name,
        category: inv.category,
        awaitingImageInterpretation: true,
        ...(inv.image?.modality ? { modality: inv.image.modality } : {}),
      });
    } else {
      orderedResults.push({
        id: inv.id,
        name: inv.name,
        category: inv.category,
        result: inv.result,
      });
    }
  }

  const ctx: CaseConsultContext = {
    caseId: caseData.id,
    excludeCaseIds,
    step,
    stepName: CASE_STEP_NAMES[step],
    stage,
    title: caseData.title,
    specialty: caseData.specialty,
    difficulty: caseData.difficulty,
    patientSummary: {
      age: brief.age,
      sex: brief.sex,
      setting: brief.setting,
      chiefComplaint: brief.chiefComplaint,
      hpi: brief.hpi,
      vitals,
      examFindings,
      abnormalExamFindings,
      allergies: [...brief.chartNotes.allergies],
      medications: [...brief.chartNotes.medications],
      pastHistory: [...brief.chartNotes.pastHistory],
      socialHistory: brief.chartNotes.socialHistory,
    },
    orderedResults,
  };

  if (step >= 3) {
    const dxLabel = selectedDiagnosisId
      ? caseData.differentials.find((d) => d.id === selectedDiagnosisId)?.label
      : undefined;
    if (dxLabel) ctx.learnerDraftDiagnosis = dxLabel;

    if (selectedComorbidityIds.length > 0) {
      const comorbLabels = selectedComorbidityIds
        .map((id) => caseData.comorbidities.find((c) => c.id === id)?.label)
        .filter((l): l is string => Boolean(l));
      if (comorbLabels.length > 0) ctx.learnerDraftComorbidities = comorbLabels;
    }
  }

  if (step >= 4 && selectedManagementIds.length > 0) {
    const mgmtLabels = selectedManagementIds
      .map((id) => caseData.management.find((m) => m.id === id)?.label)
      .filter((l): l is string => Boolean(l));
    if (mgmtLabels.length > 0) ctx.learnerDraftManagement = mgmtLabels;
  }

  if (stage === 'review' && result !== null) {
    const confirmedDiagnosis =
      caseData.differentials.find((d) => d.id === caseData.correctDiagnosisId)?.label ?? caseData.title;
    ctx.reviewSummary = {
      confirmedDiagnosis,
      scorePercent: result.breakdown.total,
      explanation: caseData.explanation,
      keyPoints: [...caseData.keyPoints],
      pitfalls: [...caseData.pitfalls],
    };
  }

  return ctx;
}

/**
 * Formats the visible case snapshot injected into LLM prompts.
 * Guarantees no hidden case answers or unrevealed reports appear in active mode.
 */
export function buildCaseContextPromptBlock(ctx: CaseConsultContext): string {
  const { patientSummary: p } = ctx;
  const lines: string[] = [];

  if (ctx.stage === 'review') {
    lines.push(`COMPLETED CASE DEBRIEF CONTEXT (Step 5/5 · ${ctx.stepName})`);
  } else {
    lines.push(`VISIBLE CASE SNAPSHOT (Step ${ctx.step}/5 · ${ctx.stepName} · NO-SPOILER MODE)`);
  }

  lines.push(`Setting: ${p.setting} | Specialty: ${ctx.specialty} | Difficulty: ${ctx.difficulty}`);
  lines.push(`Patient: ${p.age}-year-old ${p.sex}`);
  lines.push(`Chief Complaint: ${p.chiefComplaint}`);
  lines.push(`HPI: ${p.hpi}`);
  lines.push(`Vitals: ${p.vitals.join(' | ')}`);
  lines.push(`Exam Findings: ${p.examFindings.join(' | ')}`);
  lines.push(`Allergies: ${p.allergies.length > 0 ? p.allergies.join(', ') : 'None documented'}`);
  lines.push(`Medications: ${p.medications.length > 0 ? p.medications.join('; ') : 'None'}`);
  lines.push(`Past History: ${p.pastHistory.length > 0 ? p.pastHistory.join('; ') : 'None'}`);
  if (p.socialHistory.trim().length > 0) {
    lines.push(`Social History: ${p.socialHistory}`);
  }

  if (ctx.orderedResults.length > 0) {
    lines.push('');
    lines.push('Ordered Investigations So Far:');
    for (const r of ctx.orderedResults) {
      if (r.awaitingImageInterpretation) {
        const mod = r.modality ?? 'imaging';
        lines.push(
          `- ${r.name} (${r.category}): [Ordered ${mod} study — learner has not revealed official report yet; do not guess unseen report findings]`,
        );
      } else {
        lines.push(`- ${r.name} (${r.category}): ${r.result ?? ''}`);
      }
    }
  } else {
    lines.push('');
    lines.push('Ordered Investigations So Far: None yet.');
  }

  if (ctx.learnerDraftDiagnosis || ctx.learnerDraftComorbidities || ctx.learnerDraftManagement) {
    lines.push('');
    lines.push('Learner Draft Selections (do not reveal whether these are graded right or wrong during active mode):');
    if (ctx.learnerDraftDiagnosis) {
      lines.push(`- Working diagnosis selected: ${ctx.learnerDraftDiagnosis}`);
    }
    if (ctx.learnerDraftComorbidities && ctx.learnerDraftComorbidities.length > 0) {
      lines.push(`- Secondary findings selected: ${ctx.learnerDraftComorbidities.join('; ')}`);
    }
    if (ctx.learnerDraftManagement && ctx.learnerDraftManagement.length > 0) {
      lines.push(`- Management drafts selected: ${ctx.learnerDraftManagement.join('; ')}`);
    }
  }

  if (ctx.stage === 'review' && ctx.reviewSummary) {
    const rev = ctx.reviewSummary;
    lines.push('');
    lines.push(`Confirmed Diagnosis: ${rev.confirmedDiagnosis}`);
    lines.push(`Learner Score: ${rev.scorePercent}%`);
    lines.push(`Case Explanation: ${rev.explanation}`);
    if (rev.keyPoints.length > 0) {
      lines.push(`Key Points: ${rev.keyPoints.join(' | ')}`);
    }
    if (rev.pitfalls.length > 0) {
      lines.push(`Pitfalls: ${rev.pitfalls.join(' | ')}`);
    }
  }

  return lines.join('\n');
}

/**
 * Generates a fallback topic anchor for PubMed/Europe PMC retrieval when a learner
 * asks a deictic question like "Brainstorm differentials for this patient".
 * Strictly avoids case title, tags, or unrevealed reports during active mode.
 */
export function buildCaseEvidenceAnchor(ctx: CaseConsultContext): string {
  if (ctx.stage === 'review' && ctx.reviewSummary) {
    return `${ctx.reviewSummary.confirmedDiagnosis} ${ctx.patientSummary.chiefComplaint}`;
  }
  const topAbnormals = ctx.patientSummary.abnormalExamFindings.slice(0, 2).join(' ');
  return `${ctx.patientSummary.chiefComplaint} ${topAbnormals} ${ctx.specialty}`.trim();
}

/** Returns 3 spoiler-free, step-specific starter prompts for Pulse Consult. */
export function getCaseQuickPrompts(ctx: CaseConsultContext): readonly CaseQuickPrompt[] {
  if (ctx.stage === 'review') {
    return [
      {
        icon: 'book-outline',
        tag: 'Pathophysiology',
        prompt: 'Explain the key pathophysiology and guideline rationale behind this diagnosis.',
      },
      {
        icon: 'warning-outline',
        tag: 'Pitfalls',
        prompt: 'What are the main management pitfalls and contraindications to avoid here?',
      },
      {
        icon: 'pulse-outline',
        tag: 'Follow-Up',
        prompt: 'What follow-up monitoring and complications should I watch for next?',
      },
    ];
  }

  switch (ctx.step) {
    case 1:
      return [
        {
          icon: 'git-branch-outline',
          tag: 'Brainstorm',
          prompt: 'Help me brainstorm key differentials to consider for this presentation without giving away the answer.',
        },
        {
          icon: 'alert-circle-outline',
          tag: 'Red Flags',
          prompt: 'Which vitals and exam findings deserve the most urgent attention here?',
        },
        {
          icon: 'compass-outline',
          tag: 'Workup Concepts',
          prompt: 'What broad diagnostic workup categories should I think about initially?',
        },
      ];
    case 2:
      return [
        {
          icon: 'analytics-outline',
          tag: 'Ordered Results',
          prompt:
            ctx.orderedResults.length > 0
              ? 'Help me interpret the results I have ordered so far without spoiling the final diagnosis.'
              : 'How should I prioritize bedside tests vs labs and imaging for this presentation?',
        },
        {
          icon: 'git-branch-outline',
          tag: 'Weigh Differentials',
          prompt: 'Which clinical features argue for and against my leading hypotheses right now?',
        },
        {
          icon: 'flask-outline',
          tag: 'Test Utility',
          prompt: 'What is the diagnostic purpose and yield of commonly ordered tests for these symptoms?',
        },
      ];
    case 3:
      return [
        {
          icon: 'layers-outline',
          tag: 'Compare',
          prompt: 'Help me compare the main differentials for this presentation without giving away the diagnosis.',
        },
        {
          icon: 'alert-circle-outline',
          tag: 'Comorbidities',
          prompt: 'What secondary conditions or complications should I screen for given this chart?',
        },
        {
          icon: 'clipboard-outline',
          tag: 'Chart Findings',
          prompt: 'Which findings from the patient chart carry the most weight for narrowing the diagnosis?',
        },
      ];
    case 4:
    case 5:
      return [
        {
          icon: 'medkit-outline',
          tag: 'Stabilization',
          prompt: 'Walk through the general stabilization principles for this clinical picture without telling me which options to pick.',
        },
        {
          icon: 'shield-checkmark-outline',
          tag: 'Safety Check',
          prompt: 'What patient safety factors from the allergies, medications, and vitals should guide treatment?',
        },
        {
          icon: 'warning-outline',
          tag: 'Harm Risks',
          prompt: 'What categories of urgent interventions vs potentially harmful actions should I think through here?',
        },
      ];
  }
}
