import type { CaseAnswers, ClinicalCase, ValueTier } from '@/types/case';
import type {
  CaseResult,
  ComorbidityOutcome,
  Grade,
  ManagementBreakdown,
  ManagementOutcome,
  ScoreBreakdown,
  StewardshipBreakdown,
  TestOutcome,
} from '@/types/progress';

/** Component maxima — they always add up to 100. */
export const STEWARDSHIP_MAX = 30;
export const DIAGNOSIS_MAX = 40;
export const MANAGEMENT_MAX = 30;

/** Best score at or above which a case counts as mastered. */
export const MASTERY_THRESHOLD = 70;
/** Minimum score for a "passing" performance. */
export const PASS_THRESHOLD = 60;
/** XP/coin multiplier for replaying an already completed case. */
export const REPLAY_REWARD_FACTOR = 0.35;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));
const round = (n: number): number => Math.round(n);
const safeDiv = (part: number, total: number): number | null => (total === 0 ? null : part / total);

export function gradeForScore(score: number): Grade {
  if (score >= 90) return 'distinction';
  if (score >= 75) return 'strong';
  if (score >= 60) return 'developing';
  return 'needs_review';
}

export const GRADE_LABELS: Record<Grade, string> = {
  distinction: 'Exceptional',
  strong: 'Strong',
  developing: 'Developing',
  needs_review: 'Needs Review',
};

export const GRADE_DESCRIPTIONS: Record<Grade, string> = {
  distinction: 'You reasoned like a senior clinician — safe, focused and complete.',
  strong: 'Solid clinical reasoning with only minor gaps to close.',
  developing: 'The core plan was right, but stewardship or completeness cost you.',
  needs_review: 'Review the explanation and key points, then try the case again.',
};

export interface CaseEvaluation {
  breakdown: ScoreBreakdown;
  testOutcomes: TestOutcome[];
  managementOutcomes: ManagementOutcome[];
  comorbidityOutcomes: ComorbidityOutcome[];
  /** Correct option ids for quick highlighting in the UI. */
  correctDiagnosisId: string;
}

/**
 * Weighted coverage of a set of options across tiers.
 * Essential items carry 75% of the coverage weight and helpful items 25%; if a
 * tier is absent its weight is redistributed to the other tier.
 */
function tierCoverage(
  counts: { essential: number; helpful: number },
  totals: { essential: number; helpful: number },
): number {
  const e = safeDiv(counts.essential, totals.essential);
  const h = safeDiv(counts.helpful, totals.helpful);
  if (e !== null && h !== null) return 0.75 * e + 0.25 * h;
  if (e !== null) return e;
  if (h !== null) return h;
  return 1;
}

function uniqueValid<T extends { id: string }>(ids: string[], options: T[]): string[] {
  const valid = new Set(options.map((o) => o.id));
  return Array.from(new Set(ids.filter((id) => valid.has(id))));
}

export function evaluateCase(c: ClinicalCase, answers: CaseAnswers): CaseEvaluation {
  // ------------------------------------------------------------------ Step 1: investigations
  const ordered = uniqueValid(answers.orderedInvestigationIds, c.investigations);
  const orderedSet = new Set(ordered);

  const tests: TestOutcome[] = c.investigations.map((t) => ({
    id: t.id,
    name: t.name,
    category: t.category,
    value: t.value,
    ordered: orderedSet.has(t.id),
    result: t.result,
    rationale: t.rationale,
    ...(t.image ? { image: t.image } : {}),
  }));

  const countTier = (tier: ValueTier): { total: number; hit: number } => {
    const tierTests = tests.filter((t) => t.value === tier);
    return { total: tierTests.length, hit: tierTests.filter((t) => t.ordered).length };
  };
  const eT = countTier('essential');
  const hT = countTier('helpful');
  const uT = countTier('unnecessary');
  const xT = countTier('harmful');

  const coverage = tierCoverage({ essential: eT.hit, helpful: hT.hit }, { essential: eT.total, helpful: hT.total });
  const unnecessaryFraction = safeDiv(uT.hit, uT.total) ?? 0;
  const harmfulFraction = safeDiv(xT.hit, xT.total) ?? 0;
  const stewardshipRaw = clamp01(coverage - 0.1 * unnecessaryFraction - 0.25 * harmfulFraction);
  const stewardshipScore = round(stewardshipRaw * STEWARDSHIP_MAX);

  const stewardship: StewardshipBreakdown = {
    score: stewardshipScore,
    max: STEWARDSHIP_MAX,
    essentialOrdered: eT.hit,
    essentialTotal: eT.total,
    helpfulOrdered: hT.hit,
    helpfulTotal: hT.total,
    unnecessaryOrdered: uT.hit,
    unnecessaryTotal: uT.total,
    harmfulOrdered: xT.hit,
    harmfulTotal: xT.total,
  };

  const zeroOverTesting = uT.hit === 0 && xT.hit === 0 && eT.total > 0 && eT.hit === eT.total;

  // ------------------------------------------------------------------ Step 2: diagnosis
  const primaryCorrect = answers.selectedDiagnosisId === c.correctDiagnosisId;
  const comorbidityOptions = c.comorbidities;
  const validComorbidityIds = new Set(comorbidityOptions.map((o) => o.id));
  const selectedComorbidities = Array.from(new Set(answers.selectedComorbidityIds.filter((id) => validComorbidityIds.has(id))));
  const selectedComorbiditySet = new Set(selectedComorbidities);

  const hasComorbidities = comorbidityOptions.length > 0;
  const comorbidityMax = hasComorbidities ? 8 : 0;
  const correctComorbidities = comorbidityOptions.filter((o) => o.correct);
  const tp = correctComorbidities.filter((o) => selectedComorbiditySet.has(o.id)).length;
  const fp = selectedComorbidities.filter((id) => !correctComorbidities.some((o) => o.id === id)).length;
  const fn = correctComorbidities.length - tp;

  let comorbidityScore = 0;
  if (hasComorbidities) {
    let ratio: number;
    if (correctComorbidities.length === 0) {
      ratio = fp === 0 ? 1 : 0;
    } else {
      ratio = tp / (tp + fp + fn);
    }
    comorbidityScore = primaryCorrect ? round(ratio * comorbidityMax) : 0;
  }

  const diagnosisScore = hasComorbidities
    ? primaryCorrect
      ? comorbidityScore + round((DIAGNOSIS_MAX - comorbidityMax) * 1)
      : 0
    : primaryCorrect
      ? DIAGNOSIS_MAX
      : 0;

  const comorbidityOutcomes: ComorbidityOutcome[] = comorbidityOptions.map((o) => ({
    id: o.id,
    label: o.label,
    ...(o.detail !== undefined ? { detail: o.detail } : {}),
    correct: o.correct,
    selected: selectedComorbiditySet.has(o.id),
    rationale: o.rationale,
  }));

  // ------------------------------------------------------------------ Step 3: management
  const selectedManagement = uniqueValid(answers.selectedManagementIds, c.management);
  const selectedManagementSet = new Set(selectedManagement);
  const managementOutcomes: ManagementOutcome[] = c.management.map((m) => ({
    id: m.id,
    label: m.label,
    ...(m.detail !== undefined ? { detail: m.detail } : {}),
    value: m.value,
    selected: selectedManagementSet.has(m.id),
    rationale: m.rationale,
  }));

  const mCount = (tier: ValueTier): { total: number; hit: number } => {
    const tierOptions = managementOutcomes.filter((m) => m.value === tier);
    return { total: tierOptions.length, hit: tierOptions.filter((m) => m.selected).length };
  };
  const mE = mCount('essential');
  const mH = mCount('helpful');
  const mU = mCount('unnecessary');
  const mX = mCount('harmful');

  const mCoverage = tierCoverage({ essential: mE.hit, helpful: mH.hit }, { essential: mE.total, helpful: mH.total });
  const mUnnecessaryFraction = safeDiv(mU.hit, mU.total) ?? 0;
  const mHarmfulFraction = safeDiv(mX.hit, mX.total) ?? 0;
  const managementRaw = clamp01(mCoverage - 0.1 * mUnnecessaryFraction - 0.35 * mHarmfulFraction);
  const managementScore = round(managementRaw * MANAGEMENT_MAX);

  const management: ManagementBreakdown = {
    score: managementScore,
    max: MANAGEMENT_MAX,
    essentialSelected: mE.hit,
    essentialTotal: mE.total,
    helpfulSelected: mH.hit,
    helpfulTotal: mH.total,
    unnecessarySelected: mU.hit,
    harmfulSelected: mX.hit,
  };

  const total = Math.min(100, stewardshipScore + diagnosisScore + managementScore);
  const breakdown: ScoreBreakdown = {
    stewardship,
    diagnosis: {
      score: diagnosisScore,
      max: DIAGNOSIS_MAX,
      primaryCorrect,
      selectedDiagnosisId: answers.selectedDiagnosisId,
      correctDiagnosisId: c.correctDiagnosisId,
      comorbidityScore: hasComorbidities ? comorbidityScore : 0,
      comorbidityMax,
      correctComorbiditiesSelected: tp,
      correctComorbiditiesTotal: correctComorbidities.length,
      incorrectComorbiditiesSelected: fp,
    },
    management,
    total,
    grade: gradeForScore(total),
    zeroOverTesting,
    safeManagement: mX.hit === 0,
    allEssentialManagement: mE.total > 0 && mE.hit === mE.total,
    perfect: total === 100 && mX.hit === 0,
  };

  return {
    breakdown,
    testOutcomes: tests,
    managementOutcomes,
    comorbidityOutcomes,
    correctDiagnosisId: c.correctDiagnosisId,
  };
}

export interface RewardInput {
  xpReward: number;
  coinReward: number;
  breakdown: ScoreBreakdown;
  /** Best previous score for this case, or null if never completed. */
  previousBest: number | null;
}

export interface RewardResult {
  xpEarned: number;
  coinsEarned: number;
  isReplay: boolean;
  newBest: boolean;
  previousBest: number | null;
  improvementBonusXp: number;
}

/**
 * Reward curve:
 *  - quality factor = 0.5 + 0.5 × (score / 100), so even a weak attempt earns something.
 *  - perfect score adds a small bonus.
 *  - replays of an already completed case earn 35% of normal XP/coins, so ranks reflect
 *    breadth of learning rather than grinding a single case.
 *  - setting a new best score on a replay earns an improvement bonus.
 */
export function computeRewards(input: RewardInput): RewardResult {
  const { breakdown, previousBest, xpReward, coinReward } = input;
  const quality = 0.5 + 0.5 * (breakdown.total / 100);
  const baseXp = round(xpReward * quality) + (breakdown.perfect ? 10 : 0);
  const baseCoins = round(coinReward * quality) + (breakdown.perfect ? 5 : 0);

  const isReplay = previousBest !== null;
  const newBest = previousBest === null || breakdown.total > previousBest;

  if (!isReplay) {
    return {
      xpEarned: baseXp,
      coinsEarned: baseCoins,
      isReplay: false,
      newBest: true,
      previousBest: null,
      improvementBonusXp: 0,
    };
  }

  const improvementBonusXp = newBest ? round((breakdown.total - previousBest) * 0.8) + 10 : 0;
  const improvementBonusCoins = newBest ? 5 : 0;
  const xpEarned = Math.max(5, round(baseXp * REPLAY_REWARD_FACTOR) + improvementBonusXp);
  const coinsEarned = Math.max(2, round(baseCoins * REPLAY_REWARD_FACTOR) + improvementBonusCoins);

  return {
    xpEarned,
    coinsEarned,
    isReplay: true,
    newBest,
    previousBest,
    improvementBonusXp,
  };
}

/** Evaluates a case and attaches XP/coin rewards (streak/trophies are added by the store). */
export function buildCaseResult(c: ClinicalCase, answers: CaseAnswers, previousBest: number | null): CaseResult {
  const evaluation = evaluateCase(c, answers);
  const rewards = computeRewards({
    xpReward: c.xpReward,
    coinReward: c.coinReward,
    breakdown: evaluation.breakdown,
    previousBest,
  });
  return {
    caseId: c.id,
    ...evaluation,
    answers,
    xpEarned: rewards.xpEarned,
    coinsEarned: rewards.coinsEarned,
    isReplay: rewards.isReplay,
    previousBest: rewards.previousBest,
    newBest: rewards.newBest,
    improvementBonusXp: rewards.improvementBonusXp,
    streakAfter: 0,
    newTrophies: [],
  };
}

export function isMasteredScore(score: number | null | undefined): boolean {
  return typeof score === 'number' && score >= MASTERY_THRESHOLD;
}
