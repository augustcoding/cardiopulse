import type { ClinicalCase, Specialty } from '@/types/case';
import type { CaseRecord, StreakState } from '@/types/progress';
import { MASTERY_THRESHOLD } from './scoring';

export interface JustCompleted {
  caseId: string;
  score: number;
  previousBest: number | null;
}

export interface TrophySnapshot {
  /** Every case currently in the app (seed + custom + follow-ups). */
  allCases: ClinicalCase[];
  /** The 10 seed root cases (follow-ups excluded). */
  seedRootCases: ClinicalCase[];
  records: Record<string, CaseRecord>;
  streak: StreakState;
  cardsReviewed: number;
  mcqsCorrect: number;
  mcqsAnswered: number;
  modulesCount: number;
  purchasesCount: number;
  promotionsCount: number;
  bookmarksCount: number;
  justCompleted?: JustCompleted;
}

/** Returns ids of every trophy whose condition is currently satisfied. */
export function earnedTrophyIds(s: TrophySnapshot): string[] {
  const earned: string[] = [];
  const records = s.records;
  const completedIds = Object.keys(records).filter((id) => (records[id]?.attempts ?? 0) > 0);
  const completedCount = completedIds.length;

  const add = (id: string, condition: boolean): void => {
    if (condition) earned.push(id);
  };

  add('first_case', completedCount >= 1);
  add('case_explorer', completedCount >= 5);
  add('case_scholar', completedCount >= 10);
  add('case_bank_master', s.seedRootCases.length > 0 && s.seedRootCases.every((c) => (records[c.id]?.attempts ?? 0) > 0));

  add('streak_3', s.streak.current >= 3 || s.streak.longest >= 3);
  add('streak_7', s.streak.current >= 7 || s.streak.longest >= 7);
  add('streak_30', s.streak.current >= 30 || s.streak.longest >= 30);

  const jc = s.justCompleted;
  add('zero_over_testing', jc !== undefined && (records[jc.caseId]?.zeroOverTesting ?? false));
  add('flawless', jc !== undefined && (records[jc.caseId]?.perfect ?? false));

  // Specialty Master: every seed root case in at least one specialty is mastered (best ≥ 70).
  const specialties = Array.from(new Set(s.seedRootCases.map((c) => c.specialty))) as Specialty[];
  const specialtyMastered = specialties.some((spec) => {
    const specCases = s.seedRootCases.filter((c) => c.specialty === spec);
    return specCases.length > 0 && specCases.every((c) => (records[c.id]?.bestScore ?? 0) >= MASTERY_THRESHOLD);
  });
  add('specialty_master', specialtyMastered);

  add('follow_up_finisher', completedIds.some((id) => s.allCases.find((c) => c.id === id)?.isFollowUp === true));

  if (jc) {
    const completedCase = s.allCases.find((c) => c.id === jc.caseId);
    add('attending_mind', completedCase?.difficulty === 'Attending' && jc.score >= 85);
    add('growth_mindset', jc.previousBest !== null && jc.score - jc.previousBest >= 20);
  }

  add('cards_25', s.cardsReviewed >= 25);
  add('cards_100', s.cardsReviewed >= 100);
  add('mcq_ace', s.mcqsCorrect >= 20);

  add('module_builder', s.modulesCount >= 1);
  add('first_purchase', s.purchasesCount >= 1);
  add('league_promoted', s.promotionsCount >= 1);
  add('pearl_collector', s.bookmarksCount >= 5);

  return earned;
}
