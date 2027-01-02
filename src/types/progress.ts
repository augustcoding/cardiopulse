import type { CaseAnswers, InvestigationImage, TestCategory, ValueTier } from './case';
import type { AiChatSettings } from './chat';

export type Grade = 'distinction' | 'strong' | 'developing' | 'needs_review';

export interface TestOutcome {
  id: string;
  name: string;
  category: TestCategory;
  value: ValueTier;
  ordered: boolean;
  result: string;
  rationale: string;
  image?: InvestigationImage;
}

export interface ManagementOutcome {
  id: string;
  label: string;
  detail?: string;
  value: ValueTier;
  selected: boolean;
  rationale: string;
}

export interface ComorbidityOutcome {
  id: string;
  label: string;
  detail?: string;
  correct: boolean;
  selected: boolean;
  rationale: string;
}

export interface StewardshipBreakdown {
  score: number;
  max: number;
  essentialOrdered: number;
  essentialTotal: number;
  helpfulOrdered: number;
  helpfulTotal: number;
  unnecessaryOrdered: number;
  unnecessaryTotal: number;
  harmfulOrdered: number;
  harmfulTotal: number;
}

export interface DiagnosisBreakdown {
  score: number;
  max: number;
  primaryCorrect: boolean;
  selectedDiagnosisId: string | null;
  correctDiagnosisId: string;
  comorbidityScore: number;
  comorbidityMax: number;
  correctComorbiditiesSelected: number;
  correctComorbiditiesTotal: number;
  incorrectComorbiditiesSelected: number;
}

export interface ManagementBreakdown {
  score: number;
  max: number;
  essentialSelected: number;
  essentialTotal: number;
  helpfulSelected: number;
  helpfulTotal: number;
  unnecessarySelected: number;
  harmfulSelected: number;
}

export interface ScoreBreakdown {
  stewardship: StewardshipBreakdown;
  diagnosis: DiagnosisBreakdown;
  management: ManagementBreakdown;
  /** 0–100 */
  total: number;
  grade: Grade;
  /** No unnecessary or harmful tests were ordered AND every essential test was ordered. */
  zeroOverTesting: boolean;
  /** No harmful management action was selected. */
  safeManagement: boolean;
  allEssentialManagement: boolean;
  perfect: boolean;
}

/** Full result of one completed attempt, returned by `recordCaseAttempt`. */
export interface CaseResult {
  caseId: string;
  breakdown: ScoreBreakdown;
  testOutcomes: TestOutcome[];
  managementOutcomes: ManagementOutcome[];
  comorbidityOutcomes: ComorbidityOutcome[];
  answers: CaseAnswers;
  xpEarned: number;
  coinsEarned: number;
  isReplay: boolean;
  previousBest: number | null;
  newBest: boolean;
  improvementBonusXp: number;
  /** Streak value after this attempt was applied. */
  streakAfter: number;
  /** Trophies newly unlocked by this attempt. */
  newTrophies: string[];
}

export interface CaseRecord {
  caseId: string;
  attempts: number;
  bestScore: number;
  lastScore: number;
  bestXp: number;
  firstCompletedAt: string;
  lastPlayedAt: string;
  zeroOverTesting: boolean;
  perfect: boolean;
  safeManagement: boolean;
}

export type ReviewRating = 'again' | 'good' | 'easy';

export interface CardProgress {
  /** `${caseId}::${cardId}` */
  key: string;
  caseId: string;
  cardId: string;
  dueDate: string;
  intervalDays: number;
  reps: number;
  lapses: number;
  lastReviewedAt: string | null;
  lastRating: ReviewRating | null;
}

export interface McqStat {
  attempts: number;
  correct: number;
  lastCorrect: boolean | null;
  lastAnsweredAt: string | null;
}

export interface CustomModule {
  id: string;
  name: string;
  caseIds: string[];
  createdAt: string;
  updatedAt: string;
}

export type BookmarkKind = 'keyPoint' | 'pitfall';

export interface Bookmark {
  id: string;
  caseId: string;
  caseTitle: string;
  kind: BookmarkKind;
  text: string;
  createdAt: string;
}

export interface StreakState {
  current: number;
  longest: number;
  lastActiveDate: string | null;
  freezes: number;
  freezesUsedTotal: number;
  /** Dates that were bridged by a streak freeze (most recent last, capped). */
  frozenDates: string[];
}

export type LeagueOutcome = 'promoted' | 'demoted' | 'held' | 'unranked';

export interface LeagueLastResult {
  weekStart: string;
  tier: number;
  rank: number;
  total: number;
  weeklyXp: number;
  outcome: LeagueOutcome;
  rewardCoins: number;
}

export interface LeagueState {
  tier: number;
  weekStart: string | null;
  lastResult: LeagueLastResult | null;
}

export interface Settings {
  themeMode: 'system' | 'light' | 'dark';
  hapticsEnabled: boolean;
  dailyGoalXp: number;
  displayName: string;
  /** GitHub repository (`owner/repo`) used for in-app APK update checks and case-feed sync. */
  githubRepo: string;
  /** ISO timestamp of the last manual GitHub sync check. */
  lastGithubSyncAt: string | null;
  /** On-device Pulse Consult AI provider configuration. */
  aiChat: AiChatSettings;
}
