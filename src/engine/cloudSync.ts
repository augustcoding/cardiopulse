import { validateCases } from '@/engine/caseValidator';
import type { ClinicalCase } from '@/types/case';
import type {
  Bookmark,
  CardProgress,
  CaseRecord,
  CustomModule,
  LeagueState,
  McqStat,
  Settings,
  StreakState,
} from '@/types/progress';

export type UserRole = 'user' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
}

export type CloudCaseStatus = 'draft' | 'published';

export interface CloudCaseRow {
  id: string;
  title: string;
  specialty: string;
  difficulty: string;
  status: CloudCaseStatus;
  caseData: ClinicalCase;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SyncableSettings {
  themeMode: Settings['themeMode'];
  hapticsEnabled: Settings['hapticsEnabled'];
  dailyGoalXp: number;
  displayName: string;
  githubRepo: string;
}

/**
 * Cloud-synced learning progress snapshot.
 * STRICTLY omits device-local secrets such as `settings.aiChat.apiKey`.
 */
export interface CloudProgressSnapshot {
  version: 1;
  xp: number;
  coins: number;
  lifetimeXp: number;
  lifetimeCoins: number;
  streak: StreakState;
  caseResults: Record<string, CaseRecord>;
  cardProgress: Record<string, CardProgress>;
  cardsReviewedTotal: number;
  mcqStats: Record<string, McqStat>;
  modules: CustomModule[];
  bookmarks: Bookmark[];
  trophies: Record<string, string>;
  league: LeagueState;
  leaguePromotions: number;
  xpLog: Record<string, number>;
  lastPlayedCaseId: string | null;
  recentCaseIds: string[];
  ownedCosmetics: string[];
  equippedBadge: string | null;
  purchasesCount: number;
  settings: SyncableSettings;
}

export interface ProgressStateSource {
  xp: number;
  coins: number;
  lifetimeXp: number;
  lifetimeCoins: number;
  streak: StreakState;
  caseResults: Record<string, CaseRecord>;
  cardProgress: Record<string, CardProgress>;
  cardsReviewedTotal: number;
  mcqStats: Record<string, McqStat>;
  modules: CustomModule[];
  bookmarks: Bookmark[];
  trophies: Record<string, string>;
  league: LeagueState;
  leaguePromotions: number;
  xpLog: Record<string, number>;
  lastPlayedCaseId: string | null;
  recentCaseIds: string[];
  ownedCosmetics: string[];
  equippedBadge: string | null;
  purchasesCount: number;
  settings: Settings;
}

/** Anti-clueing patterns shared with the automated selftest suite. */
export const MGMT_CLUE_PATTERNS: readonly RegExp[] = [
  /\bonly if\b/i,
  /\bif (sbp|bp|map|spo|o2|k\+|potassium|glucose|hr|unable|shock|loculations|mrsa|nsaid|recurrent|bleeding)\b/i,
  /\bonce (k|glucose|bp|sbp|stable|stabilised|controlled|mild|counts)\b/i,
  /\bwhen (glucose|k|bp|sbp|spo)\b/i,
  /\bdespite\b/i,
  /\bbecause\b/i,
  /\bfor presumed\b/i,
  /\bnever (delay|as a reason)\b/i,
  /\bdo not delay\b/i,
  /\bwithout delaying\b/i,
  /\bbefore calling\b/i,
  /\btargeting spo/i,
  /\btarget spo/i,
  /\btarget map\b/i,
  /\bafter confirming\b/i,
  /\b(FIRST|ONLY|IMMEDIATELY|SAME)\b/,
  /\brenal function is normal\b/i,
  /\bno active bleeding\b/i,
  /\b(rest the pancreas|stop the shaking|catch her breath|prevent fluid overload|renal protection)\b/i,
  /\b(aggressively|gently)\b/i,
];

export const COMORB_VALUE_LEAK_RE =
  /(BP \d|SBP \d|SpO₂ \d|pH \d|Cr \d|K⁺? \d|Na \d|HbA1c|glucose \d|creatinine \d|lactate \d|score \d|ALT \d|INR \d|8 mm|LVEF ~?\d)/i;

export const INV_CLUE_RE =
  /(only if|do not delay|without delaying|before calling|despite |to decide whether|to rule out|to confirm the|in addition to|door-to-|<\s*\d+\s*min|after stabilisation|after seizures|while the patient is|for outpatient|delay steroids|before ct aortogram|before antibiotics|before iv|before ercp|before lumbar puncture|before thrombolysis|non-haemolysed|to evaluate the loose stools|focus on rv|once briefly stabilised)/i;

export const DIFF_CLUE_RE = /(Burch–Wartofsky|mild, no cholangitis|medication non-adherence)/i;

export function buildCloudProgressSnapshot(state: ProgressStateSource): CloudProgressSnapshot {
  return {
    version: 1,
    xp: state.xp,
    coins: state.coins,
    lifetimeXp: state.lifetimeXp,
    lifetimeCoins: state.lifetimeCoins,
    streak: {
      ...state.streak,
      frozenDates: [...state.streak.frozenDates],
    },
    caseResults: { ...state.caseResults },
    cardProgress: { ...state.cardProgress },
    cardsReviewedTotal: state.cardsReviewedTotal,
    mcqStats: { ...state.mcqStats },
    modules: state.modules.map((m) => ({ ...m, caseIds: [...m.caseIds] })),
    bookmarks: state.bookmarks.map((b) => ({ ...b })),
    trophies: { ...state.trophies },
    league: {
      ...state.league,
      lastResult: state.league.lastResult ? { ...state.league.lastResult } : null,
    },
    leaguePromotions: state.leaguePromotions,
    xpLog: { ...state.xpLog },
    lastPlayedCaseId: state.lastPlayedCaseId,
    recentCaseIds: [...state.recentCaseIds],
    ownedCosmetics: [...state.ownedCosmetics],
    equippedBadge: state.equippedBadge,
    purchasesCount: state.purchasesCount,
    // Deliberately excludes `aiChat` so user API keys remain strictly on-device.
    settings: {
      themeMode: state.settings.themeMode,
      hapticsEnabled: state.settings.hapticsEnabled,
      dailyGoalXp: state.settings.dailyGoalXp,
      displayName: state.settings.displayName,
      githubRepo: state.settings.githubRepo,
    },
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Validates an untrusted JSON payload pulled from `public.user_progress.payload`. */
export function parseCloudProgressSnapshot(raw: unknown): CloudProgressSnapshot | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.xp !== 'number' || !Number.isFinite(raw.xp)) return null;
  if (!isRecord(raw.streak) || !isRecord(raw.caseResults)) return null;
  return raw as unknown as CloudProgressSnapshot;
}

function pickLaterIso(a: string | null | undefined, b: string | null | undefined): string | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return a >= b ? a : b;
}

function pickEarlierIso(a: string, b: string): string {
  return a <= b ? a : b;
}

/**
 * Lossless deterministic merge of local and cloud learning progress.
 * Preserves highest scores, attempts, XP, coins, streaks, SRS state, trophies,
 * bookmarks, modules, and daily XP log entries so offline work is never overwritten.
 */
export function mergeProgressSnapshots(
  local: CloudProgressSnapshot,
  remote: CloudProgressSnapshot | null,
): CloudProgressSnapshot {
  if (!remote) return local;

  // Case records: keep max scores/attempts and earliest first completion
  const caseResults: Record<string, CaseRecord> = { ...local.caseResults };
  for (const [id, rem] of Object.entries(remote.caseResults)) {
    const loc = caseResults[id];
    if (!loc) {
      caseResults[id] = rem;
      continue;
    }
    const remNewer = rem.lastPlayedAt >= loc.lastPlayedAt;
    caseResults[id] = {
      caseId: id,
      attempts: Math.max(loc.attempts, rem.attempts),
      bestScore: Math.max(loc.bestScore, rem.bestScore),
      lastScore: remNewer ? rem.lastScore : loc.lastScore,
      bestXp: Math.max(loc.bestXp, rem.bestXp),
      firstCompletedAt: pickEarlierIso(loc.firstCompletedAt, rem.firstCompletedAt),
      lastPlayedAt: remNewer ? rem.lastPlayedAt : loc.lastPlayedAt,
      zeroOverTesting: loc.zeroOverTesting || rem.zeroOverTesting,
      perfect: loc.perfect || rem.perfect,
      safeManagement: loc.safeManagement || rem.safeManagement,
    };
  }

  // Flashcard progress: keep the most recently reviewed state (or higher reps)
  const cardProgress: Record<string, CardProgress> = { ...local.cardProgress };
  for (const [key, rem] of Object.entries(remote.cardProgress)) {
    const loc = cardProgress[key];
    if (!loc) {
      cardProgress[key] = rem;
      continue;
    }
    const locTime = loc.lastReviewedAt ?? '';
    const remTime = rem.lastReviewedAt ?? '';
    if (remTime > locTime || (remTime === locTime && rem.reps > loc.reps)) {
      cardProgress[key] = rem;
    }
  }

  // MCQ stats: keep whichever side has more attempts (or more correct on tie)
  const mcqStats: Record<string, McqStat> = { ...local.mcqStats };
  for (const [key, rem] of Object.entries(remote.mcqStats)) {
    const loc = mcqStats[key];
    if (!loc) {
      mcqStats[key] = rem;
      continue;
    }
    if (rem.attempts > loc.attempts || (rem.attempts === loc.attempts && rem.correct > loc.correct)) {
      mcqStats[key] = rem;
    }
  }

  // Modules: union by ID, keeping most recently updated copy
  const moduleMap = new Map<string, CustomModule>();
  for (const m of local.modules) moduleMap.set(m.id, m);
  for (const m of remote.modules) {
    const existing = moduleMap.get(m.id);
    if (!existing || m.updatedAt > existing.updatedAt) {
      moduleMap.set(m.id, m);
    }
  }
  const modules = Array.from(moduleMap.values()).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));

  // Bookmarks: union by ID, newest first
  const bookmarkMap = new Map<string, Bookmark>();
  for (const b of local.bookmarks) bookmarkMap.set(b.id, b);
  for (const b of remote.bookmarks) {
    if (!bookmarkMap.has(b.id)) bookmarkMap.set(b.id, b);
  }
  const bookmarks = Array.from(bookmarkMap.values()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  // Trophies: union by ID, keeping earliest unlock timestamp
  const trophies: Record<string, string> = { ...local.trophies };
  for (const [id, iso] of Object.entries(remote.trophies)) {
    const locIso = trophies[id];
    trophies[id] = locIso ? pickEarlierIso(locIso, iso) : iso;
  }

  // XP log: max per day
  const xpLog: Record<string, number> = { ...local.xpLog };
  for (const [day, val] of Object.entries(remote.xpLog)) {
    xpLog[day] = Math.max(xpLog[day] ?? 0, val);
  }

  // Streak: prefer more recent active date, keep max longest/freezesUsedTotal
  const locDate = local.streak.lastActiveDate ?? '';
  const remDate = remote.streak.lastActiveDate ?? '';
  const newerStreak = remDate > locDate ? remote.streak : local.streak;
  const frozenDates = Array.from(new Set([...local.streak.frozenDates, ...remote.streak.frozenDates]))
    .sort()
    .slice(-30);
  const streak: StreakState = {
    current: Math.max(newerStreak.current, remDate === locDate ? Math.max(local.streak.current, remote.streak.current) : 0),
    longest: Math.max(local.streak.longest, remote.streak.longest),
    lastActiveDate: pickLaterIso(local.streak.lastActiveDate, remote.streak.lastActiveDate),
    freezes: Math.max(local.streak.freezes, remote.streak.freezes),
    freezesUsedTotal: Math.max(local.streak.freezesUsedTotal, remote.streak.freezesUsedTotal),
    frozenDates,
  };

  // League: keep newer weekStart / higher tier
  const locWeek = local.league.weekStart ?? '';
  const remWeek = remote.league.weekStart ?? '';
  const league: LeagueState =
    remWeek > locWeek
      ? remote.league
      : remWeek === locWeek && remote.league.tier > local.league.tier
        ? remote.league
        : local.league;

  const ownedCosmetics = Array.from(new Set([...local.ownedCosmetics, ...remote.ownedCosmetics]));
  const recentCaseIds = Array.from(new Set([...local.recentCaseIds, ...remote.recentCaseIds])).slice(0, 10);

  return {
    version: 1,
    xp: Math.max(local.xp, remote.xp),
    coins: Math.max(local.coins, remote.coins),
    lifetimeXp: Math.max(local.lifetimeXp, remote.lifetimeXp),
    lifetimeCoins: Math.max(local.lifetimeCoins, remote.lifetimeCoins),
    streak,
    caseResults,
    cardProgress,
    cardsReviewedTotal: Math.max(local.cardsReviewedTotal, remote.cardsReviewedTotal),
    mcqStats,
    modules,
    bookmarks,
    trophies,
    league,
    leaguePromotions: Math.max(local.leaguePromotions, remote.leaguePromotions),
    xpLog,
    lastPlayedCaseId: local.lastPlayedCaseId ?? remote.lastPlayedCaseId,
    recentCaseIds,
    ownedCosmetics,
    equippedBadge: local.equippedBadge ?? remote.equippedBadge,
    purchasesCount: Math.max(local.purchasesCount, remote.purchasesCount),
    settings: {
      themeMode: local.settings.themeMode,
      hapticsEnabled: local.settings.hapticsEnabled,
      dailyGoalXp: local.settings.dailyGoalXp,
      displayName: local.settings.displayName || remote.settings.displayName,
      githubRepo: local.settings.githubRepo || remote.settings.githubRepo,
    },
  };
}

/** Checks a single clinical case against the CardioPulse zero answer-clueing rules. */
export function checkCaseAntiClueing(c: ClinicalCase): string[] {
  const issues: string[] = [];
  for (const m of c.management) {
    if (m.detail && m.detail.trim().length > 0) {
      issues.push(`management.${m.id}: remove "detail" text (put reasoning in rationale instead).`);
    }
    for (const re of MGMT_CLUE_PATTERNS) {
      if (re.test(m.label)) {
        issues.push(`management.${m.id}: "${m.label}" contains a hint/threshold clue (${re.source}).`);
        break;
      }
    }
  }
  for (const cm of c.comorbidities) {
    if (cm.detail && cm.detail.trim().length > 0) {
      issues.push(`comorbidities.${cm.id}: remove "detail" text (put reasoning in rationale instead).`);
    }
    if (COMORB_VALUE_LEAK_RE.test(cm.label)) {
      issues.push(`comorbidities.${cm.id}: "${cm.label}" leaks a raw chart value.`);
    }
  }
  for (const inv of c.investigations) {
    if (INV_CLUE_RE.test(inv.name)) {
      issues.push(`investigations.${inv.id}: "${inv.name}" contains an order clue.`);
    }
  }
  for (const diff of c.differentials) {
    if (diff.sublabel && diff.sublabel.trim().length > 0) {
      issues.push(`differentials.${diff.id}: remove "sublabel" text to avoid diagnosis hints.`);
    }
    if (DIFF_CLUE_RE.test(diff.label)) {
      issues.push(`differentials.${diff.id}: "${diff.label}" contains a diagnosis clue.`);
    }
  }
  return issues;
}

export interface AdminCaseValidationResult {
  ok: boolean;
  caseData: ClinicalCase | null;
  errors: string[];
  warnings: string[];
  clueIssues: string[];
}

/**
 * Validates an Admin Case Studio draft against both the strict schema validator
 * (allowing updates to `editingCaseId`) and the zero answer-clueing audit.
 */
export function validateAdminCaseDraft(
  raw: unknown,
  existingSeedIds: readonly string[],
  editingCaseId?: string,
): AdminCaseValidationResult {
  const blockedIds = existingSeedIds.filter((id) => id !== editingCaseId);
  const schema = validateCases(raw, blockedIds);
  if (!schema.ok) {
    return {
      ok: false,
      caseData: null,
      errors: schema.errors,
      warnings: schema.warnings,
      clueIssues: [],
    };
  }
  if (schema.cases.length !== 1) {
    return {
      ok: false,
      caseData: null,
      errors: ['Admin Case Studio saves one case at a time. Provide a single case object.'],
      warnings: schema.warnings,
      clueIssues: [],
    };
  }
  const caseData = schema.cases[0]!;
  const clueIssues = checkCaseAntiClueing(caseData);
  return {
    ok: clueIssues.length === 0,
    caseData,
    errors: [],
    warnings: schema.warnings,
    clueIssues,
  };
}

/** Converts a case title into a slug-safe ID matching `caseValidator`. */
export function slugifyCaseId(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'custom-clinical-case';
}

/** Returns a valid, zero-clue starter case template for the Admin Case Studio. */
export function createBlankCaseTemplate(idSuffix = 'new-case'): ClinicalCase {
  const id = slugifyCaseId(idSuffix);
  return {
    id,
    title: 'New Clinical Case',
    subtitle: 'Short patient presentation summary',
    specialty: 'Emergency',
    difficulty: 'Resident',
    tags: ['cloud'],
    estimatedMinutes: 3,
    xpReward: 90,
    coinReward: 45,
    createdBy: 'custom',
    brief: {
      age: 45,
      sex: 'Male',
      setting: 'Emergency Room',
      chiefComplaint: 'Describe the chief complaint and duration.',
      hpi: 'Write a concise history of presenting illness including onset, progression, and pertinent negatives.',
      vitals: [
        { label: 'HR', value: '96', unit: 'bpm', status: 'normal' },
        { label: 'BP', value: '124/78', unit: 'mmHg', status: 'normal' },
        { label: 'RR', value: '18', unit: '/min', status: 'normal' },
        { label: 'SpO₂', value: '98', unit: '% RA', status: 'normal' },
        { label: 'Temp', value: '37.2', unit: '°C', status: 'normal' },
      ],
      examFindings: [
        { system: 'General', finding: 'Alert, oriented, mild discomfort.', abnormal: false },
        { system: 'Cardiopulmonary', finding: 'Clear breath sounds bilaterally; regular rhythm.', abnormal: false },
      ],
      mentorInsight: 'Short Socratic bedside clue revealed only on request.',
      chartNotes: {
        allergies: ['No known drug allergies'],
        medications: [],
        pastHistory: [],
        socialHistory: '',
      },
    },
    investigations: [
      {
        id: 'inv-1',
        name: '12-lead ECG',
        category: 'Bedside',
        value: 'essential',
        result: 'Enter objective test result here.',
        rationale: 'Explain why this test is essential.',
      },
      {
        id: 'inv-2',
        name: 'Complete blood count',
        category: 'Labs',
        value: 'helpful',
        result: 'WBC 8.4, Hb 13.8, Plt 240.',
        rationale: 'Explain why this test helps narrow the differential.',
      },
      {
        id: 'inv-3',
        name: 'Basic metabolic panel',
        category: 'Labs',
        value: 'helpful',
        result: 'Na 139, K 4.1, Cr 0.9 mg/dL.',
        rationale: 'Explain baseline electrolyte and renal context.',
      },
      {
        id: 'inv-4',
        name: 'Chest X-ray',
        category: 'Imaging',
        value: 'unnecessary',
        result: 'No acute cardiopulmonary process.',
        rationale: 'Explain why this test is low yield here.',
      },
      {
        id: 'inv-5',
        name: 'Contrast CT head',
        category: 'Imaging',
        value: 'harmful',
        result: 'No intracranial abnormality.',
        rationale: 'Explain radiation/delay harm when unindicated.',
      },
    ],
    differentials: [
      { id: 'dx-1', label: 'Primary Diagnosis' },
      { id: 'dx-2', label: 'Alternative Diagnosis A' },
      { id: 'dx-3', label: 'Alternative Diagnosis B' },
      { id: 'dx-4', label: 'Alternative Diagnosis C' },
    ],
    correctDiagnosisId: 'dx-1',
    comorbidities: [],
    management: [
      {
        id: 'mgmt-1',
        label: 'Primary guideline-directed therapy',
        value: 'essential',
        rationale: 'Cite guideline evidence and dosing rationale here.',
      },
      {
        id: 'mgmt-2',
        label: 'Supportive monitoring',
        value: 'helpful',
        rationale: 'Explain why monitoring supports safe care.',
      },
      {
        id: 'mgmt-3',
        label: 'Contraindicated intervention',
        value: 'harmful',
        rationale: 'Explain the safety harm or contraindication here.',
      },
    ],
    explanation: 'Write the comprehensive peer-reviewed clinical explanation shown at Step 5 Review.',
    keyPoints: [
      'Key clinical takeaway #1.',
      'Key clinical takeaway #2.',
    ],
    pitfalls: [
      'Common diagnostic or management pitfall #1.',
    ],
    flashcards: [
      {
        id: 'fc-1',
        front: 'What is the key diagnostic threshold?',
        back: 'State the verified guideline answer.',
      },
    ],
    mcqs: [
      {
        id: 'mcq-1',
        question: 'Which next step best aligns with current guidelines?',
        options: ['Correct option', 'Distractor A', 'Distractor B', 'Distractor C'],
        correctIndex: 0,
        rationale: 'Explain why Option A is correct with verified rationale.',
      },
    ],
  };
}
