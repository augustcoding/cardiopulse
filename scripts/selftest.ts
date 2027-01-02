/**
 * Pure-logic self test for CardioPulse engines and seed data.
 * Run with:  npx tsx scripts/selftest.ts
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { SEED_CASES, SEED_ALL_CASES } from '../src/data/seedCases';
import { CLINICAL_IMAGE_FILES } from '../src/data/clinicalImageManifest';
import { EXAMPLE_CUSTOM_CASE } from '../src/data/exampleCase';
import { parseCasesJson, validateCases } from '../src/engine/caseValidator';
import {
  compareSemver,
  extractNewCasesFromPayload,
  formatBytes,
  normalizeGithubRepo,
  parseLatestRelease,
  parseSemver,
} from '../src/engine/githubSync';
import {
  buildCloudProgressSnapshot,
  createBlankCaseTemplate,
  mergeProgressSnapshots,
  slugifyCaseId,
  validateAdminCaseDraft,
} from '../src/engine/cloudSync';
import {
  buildCaseConsultContext,
  buildCaseContextPromptBlock,
  buildCaseEvidenceAnchor,
  getCaseQuickPrompts,
} from '../src/engine/caseConsult';
import {
  buildClinicalSearchQuery,
  buildVerifiedEvidenceAnswer,
  cleanAbstractText,
  cleanJournalTitle,
  extractCitedIndices,
  isHighImpactJournal,
  isStandaloneTermQuery,
  parseEuropePmcResults,
  parsePubMedXml,
  sanitizeCitations,
  searchLocalCaseBank,
} from '../src/engine/medicalEvidence';
import {
  AI_PROVIDERS,
  askMedicalAssistant,
  buildCaseCompanionSystemPrompt,
  DEFAULT_AI_CHAT_SETTINGS,
  deriveModelsEndpointUrl,
  fetchProviderModels,
  parseGeminiModelsResponse,
  parseOpenAiModelsResponse,
  resolveModelName,
} from '../src/engine/medicalChat';
import { buildCaseResult, computeRewards, evaluateCase } from '../src/engine/scoring';
import { EMPTY_STREAK, reconcileStreak, recordStreakActivity } from '../src/engine/streaks';
import { getRankProgress, rankFor, RANKS } from '../src/engine/ranks';
import { cardKey, intervalForRating, newCardProgress, scheduleCard, previewRating, sortDeck } from '../src/engine/spacedRepetition';
import { LEAGUE_SIZE, buildLeagueTable, rolloverLeague, weeklyXpFromLog } from '../src/engine/league';
import { earnedTrophyIds } from '../src/engine/trophies';
import { TROPHIES } from '../src/data/trophies';
import type { CaseAnswers, ClinicalCase } from '../src/types/case';
import type { CaseRecord, StreakState } from '../src/types/progress';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail?: string): void {
  if (condition) {
    passed += 1;
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function eq<T>(name: string, actual: T, expected: T): void {
  check(name, actual === expected, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

// ============================================================ seed data integrity
eq('20 seed root cases', SEED_CASES.length, 20);
const followUpCount = SEED_CASES.filter((c) => c.followUp).length;
check('at least 5 follow-ups', followUpCount >= 5, `got ${followUpCount}`);
const specialtiesCovered = new Set(SEED_CASES.map((c) => c.specialty));
eq('all 8 specialties covered', specialtiesCovered.size, 8);
for (const spec of specialtiesCovered) {
  const count = SEED_CASES.filter((c) => c.specialty === spec).length;
  check(`specialty ${spec} has >= 2 cases`, count >= 2, `got ${count}`);
}
const difficultiesCovered = new Set(SEED_CASES.map((c) => c.difficulty));
eq('all 3 difficulties covered (Intern, Resident, Attending)', difficultiesCovered.size, 3);

for (const c of SEED_ALL_CASES) {
  check(`${c.id}: 6–10 investigations`, c.investigations.length >= 6 && c.investigations.length <= 10, `${c.investigations.length}`);
  check(`${c.id}: 3 flashcards`, c.flashcards.length === 3, `${c.flashcards.length}`);
  check(`${c.id}: 2–3 MCQs`, c.mcqs.length >= 2 && c.mcqs.length <= 3, `${c.mcqs.length}`);
  const tiers = new Set(c.investigations.map((t) => t.value));
  for (const tier of ['essential', 'helpful', 'unnecessary', 'harmful'] as const) {
    check(`${c.id}: investigation tier ${tier}`, tiers.has(tier));
  }
  check(`${c.id}: essential management exists`, c.management.some((m) => m.value === 'essential'));
  check(`${c.id}: harmful management exists`, c.management.some((m) => m.value === 'harmful'));
  check(`${c.id}: >= 4 differentials`, c.differentials.length >= 4);
  check(`${c.id}: 2–3 MCQ per q options consistent`, c.mcqs.every((m) => m.correctIndex >= 0 && m.correctIndex < m.options.length));
  check(`${c.id}: correct dx present`, c.differentials.some((d) => d.id === c.correctDiagnosisId));
}
const dupSeedIds = SEED_ALL_CASES.length - new Set(SEED_ALL_CASES.map((c) => c.id)).size;
eq('seed ids unique', dupSeedIds, 0);
const dupSeedCardIds = SEED_ALL_CASES.flatMap((c) => c.flashcards.map((f) => `${c.id}::${f.id}`)).length - new Set(SEED_ALL_CASES.flatMap((c) => c.flashcards.map((f) => `${c.id}::${f.id}`))).size;
eq('seed card keys unique', dupSeedCardIds, 0);

// ============================================================ validator
const seedJson = JSON.stringify(SEED_CASES);
const validatedSeeds = parseCasesJson(seedJson, []);
check('seed JSON validates through importer', validatedSeeds.ok, validatedSeeds.ok ? '' : validatedSeeds.errors.slice(0, 5).join(' | '));

const ids = SEED_ALL_CASES.map((c) => c.id);
const validatedExample = validateCases(clone(EXAMPLE_CUSTOM_CASE), ids);
check('example case validates with existing ids', validatedExample.ok, validatedExample.ok ? '' : validatedExample.errors.join(' | '));
if (validatedExample.ok) {
  eq('example case imported as custom', validatedExample.cases[0]?.createdBy, 'custom');
}

const dupExample = validateCases(clone(EXAMPLE_CUSTOM_CASE), [...ids, EXAMPLE_CUSTOM_CASE.id]);
check('duplicate id rejected', !dupExample.ok);
if (!dupExample.ok) check('duplicate error mentions id', dupExample.errors.some((e) => e.includes('already exists')));

const bad = clone(EXAMPLE_CUSTOM_CASE) as unknown as Record<string, unknown>;
bad.id = 'bad-case';
(bad.investigations as Record<string, unknown>[])[0]!.value = 'mandatory';
(bad.mcqs as Record<string, unknown>[])[0]!.correctIndex = 9;
bad.title = '';
const badResult = validateCases([bad], ids);
check('invalid case rejected', !badResult.ok);
if (!badResult.ok) {
  check('error path for bad value tier', badResult.errors.some((e) => e.includes('investigations[0].value')));
  check('error path for bad correctIndex', badResult.errors.some((e) => e.includes('mcqs[0].correctIndex')));
  check('error path for empty title', badResult.errors.some((e) => e.includes('.title')));
  check('at most 60 errors', badResult.errors.length <= 60);
}
check('invalid JSON rejected', !parseCasesJson('{not json', []).ok);
check('empty input rejected', !parseCasesJson('   ', []).ok);
check('non-array root rejected', !parseCasesJson('42', []).ok);

const noFollowNest = clone(EXAMPLE_CUSTOM_CASE) as unknown as Record<string, unknown>;
noFollowNest.id = 'bad-follow';
noFollowNest.followUp = clone(EXAMPLE_CUSTOM_CASE);
(noFollowNest.followUp as Record<string, unknown>).id = 'bad-follow-2';
const nested = validateCases([noFollowNest], ids);
check('nested follow-up accepted', nested.ok, nested.ok ? '' : nested.errors.slice(0, 3).join(' | '));
if (nested.ok) {
  check('follow-up marked', nested.cases[0]?.followUp?.isFollowUp === true);
  eq('follow-up parent id', nested.cases[0]?.followUp?.parentCaseId, 'bad-follow');
}
check('empty array rejected', !validateCases([], []).ok);
check('comorbidities optional as []', (() => { const x = validateCases(clone(EXAMPLE_CUSTOM_CASE), []); return x.ok; })());

// ============================================================ scoring
function perfectAnswers(c: ClinicalCase): CaseAnswers {
  return {
    orderedInvestigationIds: c.investigations.filter((t) => t.value === 'essential' || t.value === 'helpful').map((t) => t.id),
    selectedDiagnosisId: c.correctDiagnosisId,
    selectedComorbidityIds: c.comorbidities.filter((m) => m.correct).map((m) => m.id),
    selectedManagementIds: c.management.filter((m) => m.value === 'essential' || m.value === 'helpful').map((m) => m.id),
  };
}

for (const c of SEED_ALL_CASES) {
  const r = evaluateCase(c, perfectAnswers(c));
  eq(`${c.id}: perfect run scores 100`, r.breakdown.total, 100);
  eq(`${c.id}: stewardship 30`, r.breakdown.stewardship.score, 30);
  eq(`${c.id}: diagnosis 40`, r.breakdown.diagnosis.score, 40);
  eq(`${c.id}: management 30`, r.breakdown.management.score, 30);
  check(`${c.id}: perfect flag`, r.breakdown.perfect);
  check(`${c.id}: zeroOverTesting flag`, r.breakdown.zeroOverTesting);
}

const emptyAnswers: CaseAnswers = { orderedInvestigationIds: [], selectedDiagnosisId: null, selectedComorbidityIds: [], selectedManagementIds: [] };
for (const c of SEED_ALL_CASES) {
  const r = evaluateCase(c, emptyAnswers);
  eq(`${c.id}: empty run scores 0`, r.breakdown.total, 0);
}
const stemi = SEED_CASES[0]!;
// Order everything (shotgun) + correct dx + correct management excluding harmful → stewardship penalised
const shotgun = evaluateCase(stemi, {
  orderedInvestigationIds: stemi.investigations.map((t) => t.id),
  selectedDiagnosisId: stemi.correctDiagnosisId,
  selectedComorbidityIds: stemi.comorbidities.filter((m) => m.correct).map((m) => m.id),
  selectedManagementIds: stemi.management.filter((m) => m.value === 'essential').map((m) => m.id),
});
check('shotgun testing lowers stewardship', shotgun.breakdown.stewardship.score < 30, `got ${shotgun.breakdown.stewardship.score}`);
check('shotgun testing is flagged not zero-over-testing', !shotgun.breakdown.zeroOverTesting);
check('shotgun stewardship exact', shotgun.breakdown.stewardship.score === Math.round(Math.max(0, 1 - 0.1 * (2 / 2) - 0.25 * (1 / 1)) * 30), `got ${shotgun.breakdown.stewardship.score}`);
check('partial management < 30', shotgun.breakdown.management.score < 30);
// Essential-only tests (miss helpful, skip all unnecessary/harmful)
const essentialOnly = evaluateCase(stemi, {
  orderedInvestigationIds: stemi.investigations.filter((t) => t.value === 'essential').map((t) => t.id),
  selectedDiagnosisId: stemi.correctDiagnosisId,
  selectedComorbidityIds: stemi.comorbidities.filter((m) => m.correct).map((m) => m.id),
  selectedManagementIds: stemi.management.filter((m) => m.value === 'essential' || m.value === 'helpful').map((m) => m.id),
});
eq('essential-only stewardship = round(30*0.75)', essentialOnly.breakdown.stewardship.score, 23);
check('essential-only still zero over-testing', essentialOnly.breakdown.zeroOverTesting);
// Wrong primary dx, right secondary
const wrongDx = evaluateCase(stemi, {
  orderedInvestigationIds: [],
  selectedDiagnosisId: 'pe',
  selectedComorbidityIds: stemi.comorbidities.filter((m) => m.correct).map((m) => m.id),
  selectedManagementIds: [],
});
eq('wrong primary dx = 0 diagnosis points', wrongDx.breakdown.diagnosis.score, 0);
check('selected diagnosis captured', wrongDx.breakdown.diagnosis.selectedDiagnosisId === 'pe');
// Extra incorrect comorbidity lowers diagnosis
const partialComorb = evaluateCase(stemi, {
  orderedInvestigationIds: stemi.investigations.filter((t) => t.value === 'essential' || t.value === 'helpful').map((t) => t.id),
  selectedDiagnosisId: stemi.correctDiagnosisId,
  selectedComorbidityIds: stemi.comorbidities.filter((m) => m.correct).map((m) => m.id).concat([stemi.comorbidities.find((m) => !m.correct)!.id]),
  selectedManagementIds: stemi.management.filter((m) => m.value === 'essential' || m.value === 'helpful').map((m) => m.id),
});
check('extra wrong comorbidity lowers diagnosis below 40', partialComorb.breakdown.diagnosis.score < 40, `${partialComorb.breakdown.diagnosis.score}`);
check('extra wrong comorbidity still high', partialComorb.breakdown.diagnosis.score >= 35, `${partialComorb.breakdown.diagnosis.score}`);
// Duplicate & invalid ids are ignored
const dupAnswers = evaluateCase(stemi, {
  ...perfectAnswers(stemi),
  orderedInvestigationIds: [...perfectAnswers(stemi).orderedInvestigationIds, 'does-not-exist', 'stemi-ecg'],
  selectedComorbidityIds: [...perfectAnswers(stemi).selectedComorbidityIds, 'nope'],
  selectedManagementIds: [...perfectAnswers(stemi).selectedManagementIds, 'nope'],
});
eq('invalid/duplicate answer ids ignored', dupAnswers.breakdown.total, 100);
// Harmful management
const harmfulMgmt = evaluateCase(stemi, {
  ...perfectAnswers(stemi),
  selectedManagementIds: [...perfectAnswers(stemi).selectedManagementIds, 'stemi-lyse'],
});
check('harmful management reduces score & breaks safety', harmfulMgmt.breakdown.management.score < 30 && !harmfulMgmt.breakdown.safeManagement);

// rewards
const perfectBreakdown = evaluateCase(stemi, perfectAnswers(stemi)).breakdown;
const first = computeRewards({ xpReward: 90, coinReward: 45, breakdown: perfectBreakdown, previousBest: null });
eq('first perfect xp = 90 + 10', first.xpEarned, 100);
eq('first perfect coins = 45 + 5', first.coinsEarned, 50);
check('first attempt not replay & new best', !first.isReplay && first.newBest);
const replayWorse = computeRewards({ xpReward: 90, coinReward: 45, breakdown: { ...perfectBreakdown, total: 50, perfect: false }, previousBest: 90 });
const baseWorse = Math.round(90 * (0.5 + 0.5 * 0.5));
eq('replay worse xp = 35% of base', replayWorse.xpEarned, Math.max(5, Math.round(baseWorse * 0.35)));
check('replay worse not new best, no improvement bonus', !replayWorse.newBest && replayWorse.improvementBonusXp === 0);
const replayBetter = computeRewards({ xpReward: 90, coinReward: 45, breakdown: perfectBreakdown, previousBest: 60 });
eq('replay improvement bonus', replayBetter.improvementBonusXp, Math.round((100 - 60) * 0.8) + 10);
check('replay better is new best', replayBetter.newBest && replayBetter.isReplay);

// ============================================================ streaks
function d(s: string): Date { return new Date(`${s}T10:00:00`); }
let s: StreakState = { ...EMPTY_STREAK, freezes: 2 };
let r = recordStreakActivity(s, d('2026-12-01'));
eq('first activity streak 1', r.state.current, 1);
s = r.state;
r = recordStreakActivity(s, d('2026-12-01'));
check('same-day activity does not extend', !r.extended && r.state.current === 1);
s = r.state;
r = recordStreakActivity(s, d('2026-12-02'));
eq('consecutive day streak 2', r.state.current, 2);
s = r.state;
// Skip Dec 3, Dec 4; return Dec 5 with 2 freezes
const rec = reconcileStreak(s, d('2026-12-05'));
eq('two missed days consume two freezes', rec.freezesConsumed, 2);
eq('streak preserved through freezes', rec.state.current, 2);
eq('freezes depleted', rec.state.freezes, 0);
check('frozen dates recorded', rec.state.frozenDates.join(',') === '2026-12-03,2026-12-04');
r = recordStreakActivity(s, d('2026-12-05'));
eq('activity after bridged days continues streak', r.state.current, 3);
check('reports freezes consumed', r.freezesConsumed === 2);
s = r.state;
// Skip Dec 6 with no freezes -> broken
const broken = reconcileStreak(s, d('2026-12-07'));
check('no freezes -> streak resets', broken.broken && broken.state.current === 0 && broken.state.lastActiveDate === null);
eq('longest retained after break', broken.state.longest, 3);
r = recordStreakActivity(broken.state, d('2026-12-07'));
eq('restart after break = 1', r.state.current, 1);
check('wasBroken flag set', r.wasBroken);
const gap3 = reconcileStreak({ ...EMPTY_STREAK, current: 5, longest: 5, lastActiveDate: '2026-12-01', freezes: 2 }, d('2026-12-05'));
check('gap bigger than freezes breaks streak', gap3.broken && gap3.state.current === 0 && gap3.state.freezes === 2);
check('same-day yesterday boundary: no misses', reconcileStreak({ ...EMPTY_STREAK, current: 4, longest: 4, lastActiveDate: '2026-12-04', freezes: 0 }, d('2026-12-05')).state.current === 4);
check('future lastActive normalised', reconcileStreak({ ...EMPTY_STREAK, current: 2, longest: 2, lastActiveDate: '2026-12-10', freezes: 0 }, d('2026-12-05')).state.lastActiveDate === '2026-12-05');

// ============================================================ ranks
check('ranks start at Intern', rankFor(0, 0).current.id === 'intern');
check('xp alone without trophies holds rank', rankFor(500, 0).current.id === 'intern');
check('xp + trophies promote', rankFor(200, 1).current.id === 'junior-resident');
check('senior resident', rankFor(600, 3).current.id === 'senior-resident');
check('registrar', rankFor(1200, 6).current.id === 'registrar');
check('specialist', rankFor(2200, 9).current.id === 'specialist');
check('super specialist', rankFor(3500, 12).current.id === 'super-specialist');
check('max rank has no next', getRankProgress(5000, 20).next === null && getRankProgress(5000, 20).progress === 1);
const rp = getRankProgress(300, 1);
eq('rank progress index', rp.index, 1);
eq('xp into rank', rp.xpIntoRank, 100);
eq('xp for next', rp.xpForNext, 400);
eq('trophies to next', rp.trophiesToNext, 2);
check('progress is min(xp, trophy)', Math.abs(rp.progress - Math.min(100 / 400, 0 / 2)) < 1e-9);
check('rank thresholds monotonic', RANKS.every((r2, i) => i === 0 || (r2.minXp > RANKS[i - 1]!.minXp && r2.minTrophies > RANKS[i - 1]!.minTrophies)));

// ============================================================ spaced repetition
const now = d('2026-12-01');
const c0 = scheduleCard(undefined, 'case', 'card', 'good', now);
eq('new card good -> 1 day', c0.intervalDays, 1);
eq('new card due date', c0.dueDate, '2026-12-02');
const c1 = scheduleCard(c0, 'case', 'card', 'good', d('2026-12-02'));
eq('good again -> 2 days', c1.intervalDays, 2);
const c2 = scheduleCard(c1, 'case', 'card', 'good', d('2026-12-04'));
eq('good again -> 4 days', c2.intervalDays, 4);
const cEasy = scheduleCard(c2, 'case', 'card', 'easy', d('2026-12-08'));
eq('easy from 4 -> round(4*2.8)+1 = 12', cEasy.intervalDays, 12);
const cNewEasy = scheduleCard(undefined, 'case', 'card', 'easy', now);
eq('new card easy -> 3 days', cNewEasy.intervalDays, 3);
const cAgain = scheduleCard(c2, 'case', 'card', 'again', d('2026-12-08'));
eq('again -> due today', cAgain.dueDate, '2026-12-08');
eq('again -> 0 interval', cAgain.intervalDays, 0);
eq('again increments lapses', cAgain.lapses, 1);
const cAfterAgain = scheduleCard(cAgain, 'case', 'card', 'good', d('2026-12-09'));
eq('good after lapse -> 1 day', cAfterAgain.intervalDays, 1);
eq('preview label good', previewRating(c2, 'good').label, 'Good · 9 days');
eq('interval helper again', intervalForRating(c2, 'again'), 0);
const locked = newCardProgress('case', 'locked', '2026-12-01');
eq('card key format', locked.key, cardKey('case', 'locked'));
const sorted = sortDeck([{ ...locked, key: 'a', dueDate: '2026-12-10', reps: 2 }, { ...locked, key: 'b', dueDate: '2026-11-30', reps: 2 }, { ...locked, key: 'c', dueDate: '2026-12-01', reps: 0 }], '2026-12-01');
check('sortDeck due first oldest first', sorted.map((x) => x.key).join(',') === 'b,c,a');

// ============================================================ league
const weekStart = '2026-12-28'; // Monday
const mid = new Date('2026-12-31T12:00:00');
const table = buildLeagueTable({ weekStart, tier: 0, userXp: 120, now: mid });
eq('league has 15 members', table.members.length, LEAGUE_SIZE);
eq('ranks are sequential', table.members.map((m) => m.rank).join(','), Array.from({ length: LEAGUE_SIZE }, (_, i) => i + 1).join(','));
check('members sorted by xp desc', table.members.every((m, i) => i === 0 || (table.members[i - 1]?.xp ?? 0) >= m.xp));
const tableAgain = buildLeagueTable({ weekStart, tier: 0, userXp: 120, now: mid });
eq('league table deterministic', JSON.stringify(table), JSON.stringify(tableAgain));
const endOfWeek = new Date('2027-01-03T23:59:00');
const finalTable = buildLeagueTable({ weekStart, tier: 0, userXp: 0, now: endOfWeek });
check('bots reach targets at week end', finalTable.members.filter((m) => !m.isUser).every((m) => m.xp > 0));
const huge = buildLeagueTable({ weekStart, tier: 0, userXp: 99999, now: mid });
eq('user with huge xp ranks 1', huge.userRank, 1);
check('promotion zone', huge.promotionZone);
const zero = buildLeagueTable({ weekStart, tier: 0, userXp: 0, now: mid });
check('zero xp user is in demotion zone', zero.demotionZone);

const roll1 = rolloverLeague({ previousWeekStart: '2026-12-21', tier: 0, previousWeekXp: 5000, currentWeekStart: weekStart });
check('top 3 promotes', roll1.promoted && roll1.tier === 1 && roll1.lastResult?.outcome === 'promoted');
check('promotion rewards coins', roll1.rewardCoins > 0);
const roll2 = rolloverLeague({ previousWeekStart: '2026-12-21', tier: 2, previousWeekXp: 0, currentWeekStart: weekStart });
check('zero xp week is unranked, no demotion', roll2.lastResult?.outcome === 'unranked' && roll2.tier === 2 && roll2.rewardCoins === 0);
const roll3 = rolloverLeague({ previousWeekStart: '2026-12-21', tier: 1, previousWeekXp: 1, currentWeekStart: weekStart });
check('1 xp week is demoted', roll3.lastResult?.outcome === 'demoted' && roll3.tier === 0);
const roll4 = rolloverLeague({ previousWeekStart: '2026-12-21', tier: 3, previousWeekXp: 99999, currentWeekStart: weekStart });
check('diamond top 3 holds at diamond with rank-1 reward', roll4.tier === 3 && roll4.lastResult?.outcome === 'held' && roll4.rewardCoins === 150);
const roll5 = rolloverLeague({ previousWeekStart: null, tier: 0, previousWeekXp: 0, currentWeekStart: weekStart });
check('first sync anchors week', roll5.weekStart === weekStart && roll5.lastResult === null && roll5.tier === 0);
const roll6 = rolloverLeague({ previousWeekStart: '2026-12-28', tier: 0, previousWeekXp: 50, currentWeekStart: '2026-12-28' });
check('same week no rollover', roll6.lastResult === null);
eq('weekly xp sum', weeklyXpFromLog({ '2026-12-28': 10, '2026-12-29': 20, '2027-01-04': 100 }, weekStart), 30);

// ============================================================ trophies
check('every trophy id has a definition', earnedTrophyIds({ allCases: [], seedRootCases: [], records: {}, streak: EMPTY_STREAK, cardsReviewed: 0, mcqsCorrect: 0, mcqsAnswered: 0, modulesCount: 0, purchasesCount: 0, promotionsCount: 0, bookmarksCount: 0 }).length === 0);
eq('trophy definitions count', TROPHIES.length, 20);
const recId = stemi.id;
const records: Record<string, CaseRecord> = {
  [recId]: { caseId: recId, attempts: 1, bestScore: 100, lastScore: 100, bestXp: 100, firstCompletedAt: 'x', lastPlayedAt: 'x', zeroOverTesting: true, perfect: true, safeManagement: true },
};
const t1 = earnedTrophyIds({
  allCases: SEED_ALL_CASES,
  seedRootCases: SEED_CASES,
  records,
  streak: { ...EMPTY_STREAK, current: 3, longest: 3 },
  cardsReviewed: 25,
  mcqsCorrect: 1,
  mcqsAnswered: 1,
  modulesCount: 1,
  purchasesCount: 1,
  promotionsCount: 0,
  bookmarksCount: 5,
  justCompleted: { caseId: recId, score: 100, previousBest: null },
});
for (const id of ['first_case', 'streak_3', 'zero_over_testing', 'flawless', 'cards_25', 'module_builder', 'first_purchase', 'pearl_collector']) {
  check(`trophy unlocked: ${id}`, t1.includes(id));
}
const followUpId = SEED_ALL_CASES.find((c) => c.isFollowUp)!.id;
const tFollow = earnedTrophyIds({
  allCases: SEED_ALL_CASES, seedRootCases: SEED_CASES, streak: EMPTY_STREAK, cardsReviewed: 0, mcqsCorrect: 0, mcqsAnswered: 0, modulesCount: 0, purchasesCount: 0, promotionsCount: 0, bookmarksCount: 0,
  records: { ...records, [followUpId]: { ...records[recId]!, caseId: followUpId } },
  justCompleted: { caseId: followUpId, score: 75, previousBest: null },
});
check('follow-up finisher trophy unlocked by follow-up completion', tFollow.includes('follow_up_finisher'));
check('no follow-up trophy before any follow-up completion', !t1.includes('follow_up_finisher'));
check('no growth trophy on first attempt', !t1.includes('growth_mindset'));
const t2 = earnedTrophyIds({
  allCases: SEED_ALL_CASES, seedRootCases: SEED_CASES, records, streak: EMPTY_STREAK, cardsReviewed: 0, mcqsCorrect: 0, mcqsAnswered: 0, modulesCount: 0, purchasesCount: 0, promotionsCount: 0, bookmarksCount: 0,
  justCompleted: { caseId: recId, score: 100, previousBest: 70 },
});
check('growth trophy on +30 improvement', t2.includes('growth_mindset'));
// specialty master: master both cardiology seed roots
const cardioIds = SEED_CASES.filter((c) => c.specialty === 'Cardiology').map((c) => c.id);
const cardioRecords: Record<string, CaseRecord> = {};
for (const id of cardioIds) cardioRecords[id] = { ...records[recId]!, caseId: id, bestScore: 80 };
const t3 = earnedTrophyIds({ allCases: SEED_ALL_CASES, seedRootCases: SEED_CASES, records: cardioRecords, streak: EMPTY_STREAK, cardsReviewed: 0, mcqsCorrect: 0, mcqsAnswered: 0, modulesCount: 0, purchasesCount: 0, promotionsCount: 0, bookmarksCount: 0 });
check('specialty master requires all cases in a specialty', t3.includes('specialty_master'));
const t4 = earnedTrophyIds({ allCases: SEED_ALL_CASES, seedRootCases: SEED_CASES, records: { [cardioIds[0]!]: cardioRecords[cardioIds[0]!]! }, streak: EMPTY_STREAK, cardsReviewed: 0, mcqsCorrect: 0, mcqsAnswered: 0, modulesCount: 0, purchasesCount: 0, promotionsCount: 0, bookmarksCount: 0 });
check('specialty master not yet with partial specialty', !t4.includes('specialty_master'));

const attendingCase = SEED_CASES.find((c) => c.difficulty === 'Attending')!;
check('seed bank includes Attending-level cases', attendingCase !== undefined);
const tAttending = earnedTrophyIds({
  allCases: SEED_ALL_CASES,
  seedRootCases: SEED_CASES,
  records: { [attendingCase.id]: { ...records[recId]!, caseId: attendingCase.id, bestScore: 92 } },
  streak: EMPTY_STREAK,
  cardsReviewed: 0,
  mcqsCorrect: 0,
  mcqsAnswered: 0,
  modulesCount: 0,
  purchasesCount: 0,
  promotionsCount: 0,
  bookmarksCount: 0,
  justCompleted: { caseId: attendingCase.id, score: 92, previousBest: null },
});
check('attending_mind trophy unlockable with seed bank', tAttending.includes('attending_mind'));

// ============================================================ store-level scoring sanity on buildCaseResult
const res = buildCaseResult(stemi, perfectAnswers(stemi), null);
eq('buildCaseResult total', res.breakdown.total, 100);
check('buildCaseResult xp > base on perfect', res.xpEarned === 100);
check('test outcomes length matches case', res.testOutcomes.length === stemi.investigations.length);

// ============================================================ GitHub sync & update engine
eq('normalizeGithubRepo plain', normalizeGithubRepo('augustcoding/cardiopulse'), 'augustcoding/cardiopulse');
eq('normalizeGithubRepo https url', normalizeGithubRepo('https://github.com/augustcoding/cardiopulse.git'), 'augustcoding/cardiopulse');
eq('normalizeGithubRepo trailing slash + subpath', normalizeGithubRepo('https://github.com/augustcoding/cardiopulse/releases/'), 'augustcoding/cardiopulse');
eq('normalizeGithubRepo rejects invalid', normalizeGithubRepo('not a repo'), null);
eq('normalizeGithubRepo rejects empty', normalizeGithubRepo('   '), null);

check('parseSemver v-prefix', JSON.stringify(parseSemver('v1.2.3')) === '[1,2,3]');
check('parseSemver 2-part', JSON.stringify(parseSemver('2.4')) === '[2,4,0]');
eq('parseSemver invalid', parseSemver('abc'), null);
check('compareSemver 1.1.0 > 1.0.0', compareSemver('1.1.0', '1.0.0') > 0);
check('compareSemver 1.10.0 > 1.2.0', compareSemver('v1.10.0', '1.2.0') > 0);
eq('compareSemver equal with v', compareSemver('v1.1.0', '1.1.0'), 0);
check('compareSemver older < newer', compareSemver('1.0.9', '1.1.0') < 0);
eq('formatBytes MB', formatBytes(73_400_320), '70.0 MB');
eq('formatBytes KB', formatBytes(512_000), '500 KB');
eq('formatBytes null', formatBytes(null), '');

const parsedRelease = parseLatestRelease(
  {
    tag_name: 'v1.2.0',
    name: 'CardioPulse v1.2.0',
    body: 'New features and cases.',
    published_at: '2026-12-30T12:00:00Z',
    html_url: 'https://github.com/augustcoding/cardiopulse/releases/tag/v1.2.0',
    assets: [
      { name: 'checksums.txt', browser_download_url: 'https://example.com/checksums.txt', size: 128 },
      { name: 'CardioPulse-v1.2.0-android.apk', browser_download_url: 'https://example.com/app.apk', size: 75_000_000 },
    ],
  },
  '1.1.0',
);
check('parseLatestRelease succeeds', parsedRelease !== null);
if (parsedRelease) {
  check('parseLatestRelease detects update', parsedRelease.hasUpdate);
  eq('parseLatestRelease latestVersion', parsedRelease.latestVersion, '1.2.0');
  eq('parseLatestRelease picks apk asset', parsedRelease.apkName, 'CardioPulse-v1.2.0-android.apk');
  eq('parseLatestRelease apkUrl', parsedRelease.apkUrl, 'https://example.com/app.apk');
}
const sameVersionRelease = parseLatestRelease({ tag_name: 'v1.1.0', assets: [] }, '1.1.0');
check('parseLatestRelease up-to-date hasUpdate false', sameVersionRelease !== null && !sameVersionRelease.hasUpdate);
eq('parseLatestRelease rejects missing tag', parseLatestRelease({ name: 'Broken' }, '1.1.0'), null);

const syncSeen = new Set<string>(SEED_ALL_CASES.map((c) => c.id));
const firstExtract = extractNewCasesFromPayload(clone(EXAMPLE_CUSTOM_CASE), syncSeen);
eq('extractNewCasesFromPayload adds new case', firstExtract.added.length, 1);
eq('extractNewCasesFromPayload zero errors', firstExtract.errors.length, 0);
check('extractNewCasesFromPayload mutates seenIds', syncSeen.has(EXAMPLE_CUSTOM_CASE.id));
const secondExtract = extractNewCasesFromPayload(clone(EXAMPLE_CUSTOM_CASE), syncSeen);
eq('extractNewCasesFromPayload skips already installed', secondExtract.added.length, 0);
eq('extractNewCasesFromPayload counts skipped', secondExtract.skippedIds.length, 1);
eq('extractNewCasesFromPayload no error on skip', secondExtract.errors.length, 0);

// ============================================================ cases-feed/*.json validation
const feedDir = path.resolve(process.cwd(), 'cases-feed');
check('cases-feed directory exists', fs.existsSync(feedDir));
if (fs.existsSync(feedDir)) {
  const feedFiles = fs
    .readdirSync(feedDir)
    .filter((f: string) => f.toLowerCase().endsWith('.json'))
    .sort();
  check('cases-feed has at least 2 starter JSON files', feedFiles.length >= 2, `got ${feedFiles.length}`);
  const feedSeenIds = new Set<string>(SEED_ALL_CASES.map((c) => c.id));
  for (const file of feedFiles) {
    const rawText = fs.readFileSync(path.join(feedDir, file), 'utf8');
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText) as unknown;
    } catch (e) {
      check(`cases-feed/${file}: valid JSON`, false, e instanceof Error ? e.message : 'parse error');
      continue;
    }
    const extracted = extractNewCasesFromPayload(parsed, feedSeenIds);
    check(
      `cases-feed/${file}: validates with 0 errors`,
      extracted.errors.length === 0 && extracted.added.length > 0,
      extracted.errors.join(' | '),
    );
    eq(`cases-feed/${file}: 0 validation warnings`, extracted.warnings.length, 0);
    for (const fc of extracted.added) {
      const tiers = new Set(fc.investigations.map((t) => t.value));
      for (const tier of ['essential', 'helpful', 'unnecessary', 'harmful'] as const) {
        check(`feed ${fc.id}: investigation tier ${tier}`, tiers.has(tier));
      }
      eq(`feed ${fc.id}: perfect run scores 100`, evaluateCase(fc, perfectAnswers(fc)).breakdown.total, 100);
      eq(`feed ${fc.id}: empty run scores 0`, evaluateCase(fc, emptyAnswers).breakdown.total, 0);
    }
  }
}

// ============================================================ Pulse Consult (verified medical RAG engine)
eq(
  'buildClinicalSearchQuery strips filler and keeps specific medical terms',
  buildClinicalSearchQuery('What is the first-line treatment for acute pulmonary embolism?'),
  'pulmonary embolism treatment',
);
check(
  'buildClinicalSearchQuery normalizes UK spelling and slashes',
  buildClinicalSearchQuery('ADA/EASD insulin/fluid hyperkalaemia HHS').includes('hyperkalemia') &&
    buildClinicalSearchQuery('ADA/EASD insulin/fluid hyperkalaemia HHS').includes('ada'),
);
check(
  'buildClinicalSearchQuery carries prior clinical context for short follow-ups',
  buildClinicalSearchQuery('What if potassium is 3.0?', '2024 ADA/EASD management for HHS').includes('hyperosmolar'),
);
eq('cleanAbstractText removes raw HTML tags', cleanAbstractText('<h4>Background</h4> <p>Insulin &amp; fluids.</p>'), 'Background Insulin & fluids.');
eq('cleanAbstractText removes encoded HTML tags', cleanAbstractText('Sepsis: from &lt;i&gt;bundles&lt;/i&gt; to biology.'), 'Sepsis: from bundles to biology.');
eq('cleanJournalTitle strips verbose PubMed subtitle', cleanJournalTitle('Europace : European pacing, arrhythmias, and cardiac electrophysiology'), 'Europace');
check('isHighImpactJournal detects NEJM', isHighImpactJournal('N Engl J Med'));
check('isHighImpactJournal detects Diabetes Care', isHighImpactJournal('Diabetes Care'));
check('isHighImpactJournal detects JACC full name', isHighImpactJournal('Journal of the American College of Cardiology'));
check('isHighImpactJournal detects flagship BMJ', isHighImpactJournal('BMJ'));
check('isHighImpactJournal excludes BMJ Open', !isHighImpactJournal('BMJ open'));
check('isHighImpactJournal rejects random blog', !isHighImpactJournal('HealthTips Blog'));

const mockEpmcPayload = {
  resultList: {
    result: [
      {
        source: 'PPR',
        title: 'Unreviewed Preprint Paper',
        abstractText: 'This is a preprint that must strictly be excluded by the verified-source guard.',
        doi: '10.1101/preprint.001',
        pubYear: '2025',
      },
      {
        source: 'MED',
        pmid: '42095171',
        title: 'Emergency management of hyperkalemia in dogs and cats',
        journalTitle: 'The Canadian veterinary journal',
        pubYear: '2026',
        abstractText: 'A veterinary review of hyperkalemia in dogs and cats that must be excluded for human clinical consults.',
      },
      {
        source: 'MED',
        pmid: '38907161',
        doi: '10.2337/dci24-0032',
        title: 'Hyperglycemic Crises in Adults With Diabetes: A Consensus Report',
        authorString: 'Umpierrez GE, Davis GM, ElSayed NA',
        journalTitle: 'Diabetes Care',
        pubYear: '2024',
        pubTypeList: { pubType: ['Practice Guideline', 'Journal Article'] },
        abstractText:
          'This 2024 ADA/EASD consensus report defines hyperosmolar hyperglycemic state (HHS) as glucose >= 600 mg/dL, effective osmolality > 300 mOsm/kg, pH >= 7.30, and bicarbonate >= 15 mmol/L. Fluid resuscitation precedes low-dose insulin at 0.05 units/kg/h.',
      },
      {
        source: 'MED',
        title: 'Missing Identifiers Paper',
        abstractText: 'Even with a long abstract, a record lacking PMID, PMCID, and DOI must be excluded.',
        pubYear: '2024',
      },
    ],
  },
};
const parsedEpmc = parseEuropePmcResults(mockEpmcPayload);
eq('parseEuropePmcResults excludes preprints, veterinary, and unverified items', parsedEpmc.length, 1);
eq('parseEuropePmcResults keeps verified PMID', parsedEpmc[0]?.pmid, '38907161');
eq('parseEuropePmcResults assigns Clinical Guideline badge', parsedEpmc[0]?.evidenceBadge, 'Clinical Guideline');
check('parseEuropePmcResults flags high impact journal', parsedEpmc[0]?.isHighImpactJournal === true);
eq('parseEuropePmcResults drops off-topic papers when rankingTerms supplied', parseEuropePmcResults(mockEpmcPayload, ['gout', 'allopurinol']).length, 0);

const mockPubMedXml = `<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>39052901</PMID><Article><Journal><Title>Diabetes care</Title><JournalIssue><PubDate><Year>2024</Year></PubDate></JournalIssue></Journal><ArticleTitle>Hyperglycemic Crises in Adults With Diabetes</ArticleTitle><Abstract><AbstractText Label="CONCLUSIONS">Fluid resuscitation precedes low-dose insulin infusion in HHS.</AbstractText></Abstract><AuthorList><Author><LastName>Umpierrez</LastName><Initials>GE</Initials></Author></AuthorList><PublicationTypeList><PublicationType>Practice Guideline</PublicationType></PublicationTypeList></Article></MedlineCitation><PubmedData><ArticleIdList><ArticleId IdType="doi">10.2337/dci24-0032</ArticleId></ArticleIdList></PubmedData></PubmedArticle></PubmedArticleSet>`;
const parsedXml = parsePubMedXml(mockPubMedXml, ['hyperglycemic', 'insulin']);
eq('parsePubMedXml extracts verified abstract article', parsedXml.length, 1);
eq('parsePubMedXml pmid', parsedXml[0]?.pmid, '39052901');
eq('parsePubMedXml doi', parsedXml[0]?.doi, '10.2337/dci24-0032');
check('parsePubMedXml captures abstract text', parsedXml[0]?.abstractExcerpt.includes('Fluid resuscitation') === true);

const localHits = searchLocalCaseBank('management of acute pulmonary embolism', SEED_ALL_CASES);
check('searchLocalCaseBank finds verified PE case offline', localHits.length >= 1 && localHits[0]?.id === 'CASE:pe-massive');
eq('searchLocalCaseBank zero false positives for unrelated gout query', searchLocalCaseBank('Treatment of acute gout flare in CKD stage 4', SEED_ALL_CASES).length, 0);
eq('searchLocalCaseBank zero false positives for unimported HHS in seed bank', searchLocalCaseBank('2024 ADA/EASD criteria and fluid management for HHS', SEED_ALL_CASES).length, 0);

eq('sanitizeCitations strips out-of-range hallucinated refs', sanitizeCitations('Give heparin [1] and magic [9] or [2, 8].', 2), 'Give heparin [1] and magic  or [2].');
check('extractCitedIndices extracts valid sorted refs', JSON.stringify(extractCitedIndices('See [2] and [1, 2] and [99].', 2)) === '[1,2]');
check('buildVerifiedEvidenceAnswer refuses on 0 sources', buildVerifiedEvidenceAnswer('unknown', []).includes('Insufficient Verified Evidence'));
eq('resolveModelName defaults gemini', resolveModelName({ ...DEFAULT_AI_CHAT_SETTINGS, provider: 'gemini' }), 'gemini-flash-latest');

// Provider model preset integrity
for (const p of AI_PROVIDERS) {
  if (p.id === 'evidence_only') {
    eq('evidence_only has empty model presets', p.models.length, 0);
    continue;
  }
  check(`${p.id} has non-empty model presets`, p.models.length > 0);
  const presetIds = new Set(p.models.map((m) => m.id));
  eq(`${p.id} model preset IDs are unique`, presetIds.size, p.models.length);
  check(`${p.id} presets all have non-empty labels`, p.models.every((m) => m.label.trim().length > 0));
  check(`${p.id} presets include defaultModel ${p.defaultModel}`, presetIds.has(p.defaultModel));
}

// Endpoint URL derivation
eq('deriveModelsEndpointUrl evidence_only is null', deriveModelsEndpointUrl('evidence_only'), null);
eq(
  'deriveModelsEndpointUrl gemini',
  deriveModelsEndpointUrl('gemini'),
  'https://generativelanguage.googleapis.com/v1beta/models',
);
eq('deriveModelsEndpointUrl groq', deriveModelsEndpointUrl('groq'), 'https://api.groq.com/openai/v1/models');
eq('deriveModelsEndpointUrl openai', deriveModelsEndpointUrl('openai'), 'https://api.openai.com/v1/models');
eq(
  'deriveModelsEndpointUrl openrouter',
  deriveModelsEndpointUrl('openrouter'),
  'https://openrouter.ai/api/v1/models',
);
eq(
  'deriveModelsEndpointUrl custom chat/completions',
  deriveModelsEndpointUrl('custom', 'https://my-proxy.example.com/v1/chat/completions'),
  'https://my-proxy.example.com/v1/models',
);
eq(
  'deriveModelsEndpointUrl custom base url',
  deriveModelsEndpointUrl('custom', 'https://my-proxy.example.com/v1/'),
  'https://my-proxy.example.com/v1/models',
);
eq('deriveModelsEndpointUrl custom invalid', deriveModelsEndpointUrl('custom', 'not-a-url'), null);

// Gemini models parser filtering & ranking
const mockGeminiModelsPayload = {
  models: [
    {
      name: 'models/text-embedding-004',
      displayName: 'Text Embedding 004',
      supportedGenerationMethods: ['embedContent'],
    },
    {
      name: 'models/imagen-3.0-generate-002',
      displayName: 'Imagen 3',
      supportedGenerationMethods: ['generateContent'],
    },
    {
      name: 'models/gemini-live-2.5-flash',
      displayName: 'Gemini Live',
      supportedGenerationMethods: ['generateContent'],
    },
    {
      name: 'models/gemini-2.5-flash',
      displayName: 'Gemini 2.5 Flash',
      description: 'Previous gen Flash model',
      supportedGenerationMethods: ['generateContent', 'countTokens'],
    },
    {
      name: 'models/gemini-3.8-flash',
      displayName: 'Gemini 3.8 Flash',
      description: 'Flagship 3.x Flash model',
      supportedGenerationMethods: ['generateContent'],
    },
    {
      name: 'models/gemini-flash-latest',
      displayName: 'Gemini Flash Latest',
      description: 'Auto-updating Flash alias',
      supportedGenerationMethods: ['generateContent'],
    },
  ],
};
const parsedGeminiModels = parseGeminiModelsResponse(mockGeminiModelsPayload);
eq('parseGeminiModelsResponse keeps 3 chat models', parsedGeminiModels.length, 3);
eq('parseGeminiModelsResponse ranks gemini-flash-latest first', parsedGeminiModels[0]?.id, 'gemini-flash-latest');
eq('parseGeminiModelsResponse ranks gemini-3.8-flash before 2.5', parsedGeminiModels[1]?.id, 'gemini-3.8-flash');
eq('parseGeminiModelsResponse strips models/ prefix', parsedGeminiModels[2]?.id, 'gemini-2.5-flash');

// OpenAI-compatible models parser filtering
const parsedGroqModels = parseOpenAiModelsResponse(
  {
    data: [
      { id: 'whisper-large-v3' },
      { id: 'meta-llama/llama-guard-4-12b' },
      { id: 'llama-3.1-8b-instant' },
      { id: 'openai/gpt-oss-120b' },
    ],
  },
  'groq',
);
eq('parseOpenAiModelsResponse groq filters audio/guard', parsedGroqModels.length, 2);
eq('parseOpenAiModelsResponse groq puts recommended preset first', parsedGroqModels[0]?.id, 'openai/gpt-oss-120b');

const parsedOpenAiModels = parseOpenAiModelsResponse(
  {
    data: [
      { id: 'dall-e-3' },
      { id: 'text-embedding-3-small' },
      { id: 'gpt-4o-realtime-preview' },
      { id: 'gpt-4o-mini' },
      { id: 'gpt-4.1-mini' },
    ],
  },
  'openai',
);
eq('parseOpenAiModelsResponse openai keeps only chat models', parsedOpenAiModels.length, 2);
eq('parseOpenAiModelsResponse openai puts gpt-4o-mini first', parsedOpenAiModels[0]?.id, 'gpt-4o-mini');

async function runAsyncConsultTests(): Promise<void> {
  const mockJsonResponse = (body: unknown, status = 200): Response =>
    ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    }) as unknown as Response;

  // 1. Zero-key Verified Evidence Mode using mocked Europe PMC
  const evidenceMsg = await askMedicalAssistant({
    question: 'What are the 2024 ADA criteria for HHS?',
    history: [],
    allCases: SEED_ALL_CASES,
    settings: DEFAULT_AI_CHAT_SETTINGS,
    fetcher: async () => mockJsonResponse(mockEpmcPayload),
  });
  eq('Evidence Mode uses verified_evidence mode', evidenceMsg.mode, 'verified_evidence');
  check('Evidence Mode returns verified PubMed source', (evidenceMsg.sources?.length ?? 0) >= 1 && evidenceMsg.sources?.[0]?.pmid === '38907161');
  check('Evidence Mode includes inline [1] citation', evidenceMsg.content.includes('[1]'));

  // 2. Gemini RAG synthesis strips hallucinated [9] citation while preserving [1]
  const ragMsg = await askMedicalAssistant({
    question: '2024 ADA criteria for HHS?',
    history: [],
    allCases: [],
    settings: { ...DEFAULT_AI_CHAT_SETTINGS, provider: 'gemini', apiKey: 'test-key' },
    fetcher: async (url) => {
      if (url.includes('europepmc')) return mockJsonResponse(mockEpmcPayload);
      return mockJsonResponse({
        candidates: [
          {
            content: {
              parts: [{ text: '**Bottom Line**\nHHS requires glucose >= 600 mg/dL and osmolality > 300 mOsm/kg [1]. Fake claim [9].' }],
            },
          },
        ],
      });
    },
  });
  eq('Gemini RAG mode succeeds', ragMsg.mode, 'rag_llm');
  check('Gemini RAG keeps valid [1]', ragMsg.content.includes('[1]'));
  check('Gemini RAG strips hallucinated [9]', !ragMsg.content.includes('[9]'));
  check('Gemini RAG tracks citedIndices [1]', JSON.stringify(ragMsg.citedIndices) === '[1]');

  // 3. Zero-evidence refusal when both online & local return nothing
  const refusalMsg = await askMedicalAssistant({
    question: 'zzzznonexistentclinicalterm999',
    history: [],
    allCases: SEED_ALL_CASES,
    settings: DEFAULT_AI_CHAT_SETTINGS,
    fetcher: async () => mockJsonResponse({ resultList: { result: [] } }),
  });
  eq('Zero-evidence guard triggers no_evidence mode', refusalMsg.mode, 'no_evidence');
  eq('Zero-evidence guard attaches 0 sources', refusalMsg.sources?.length ?? 0, 0);

  // 4. Live model fetching (Gemini success, missing key, HTTP 401, Groq success)
  const geminiFetchOk = await fetchProviderModels({
    provider: 'gemini',
    apiKey: 'AIzaTestKey123',
    fetcher: async (url) => {
      check('Gemini fetch includes key query param', url.includes('key=AIzaTestKey123'));
      return mockJsonResponse(mockGeminiModelsPayload);
    },
  });
  check('Gemini live model fetch succeeds', geminiFetchOk.ok && geminiFetchOk.models.length === 3);

  let calledWithoutKey = false;
  const geminiMissingKey = await fetchProviderModels({
    provider: 'gemini',
    apiKey: '   ',
    fetcher: async () => {
      calledWithoutKey = true;
      return mockJsonResponse(mockGeminiModelsPayload);
    },
  });
  check('Missing Gemini key returns ok:false without network call', !geminiMissingKey.ok && !calledWithoutKey);

  const geminiUnauthorized = await fetchProviderModels({
    provider: 'gemini',
    apiKey: 'bad-key',
    fetcher: async () => mockJsonResponse({ error: { message: 'API key invalid' } }, 401),
  });
  check(
    'HTTP 401 returns rejected-key error',
    !geminiUnauthorized.ok && geminiUnauthorized.error.toLowerCase().includes('rejected'),
  );

  const groqFetchOk = await fetchProviderModels({
    provider: 'groq',
    apiKey: 'gsk_test_123',
    fetcher: async () =>
      mockJsonResponse({
        data: [
          { id: 'whisper-large-v3' },
          { id: 'openai/gpt-oss-120b' },
          { id: 'llama-3.1-8b-instant' },
        ],
      }),
  });
  check('Groq live model fetch succeeds & filters whisper', groqFetchOk.ok && groqFetchOk.models.length === 2);

  // 5. Active-case Pulse Consult Companion (Gemini RAG): injects snapshot & no-spoiler rules, excludes active case, strips [9]
  const mockChestPainEpmc = {
    resultList: {
      result: [
        {
          source: 'MED',
          pmid: '37622654',
          doi: '10.1093/eurheartj/ehad191',
          title: '2023 ESC Guidelines for the management of acute chest pain and coronary syndromes',
          authorString: 'Byrne RA, Rossello X, Coughlan JJ',
          journalTitle: 'Eur Heart J',
          pubYear: '2023',
          pubTypeList: { pubType: ['Practice Guideline', 'Journal Article'] },
          abstractText:
            'Patients presenting with acute chest pain, diaphoresis, and shortness of breath require rapid differential evaluation across cardiopulmonary emergencies including ischemia, aortic dissection, and pulmonary embolism.',
        },
      ],
    },
  };
  const stemiActiveCtx = buildCaseConsultContext({
    caseData: stemi,
    step: 2,
    orderedIds: ['stemi-ecg'],
    revealedReports: {},
    selectedDiagnosisId: null,
    selectedComorbidityIds: [],
    selectedManagementIds: [],
    result: null,
  });
  let capturedSystem = '';
  let capturedUserPrompt = '';
  const activeCaseRag = await askMedicalAssistant({
    question: 'Brainstorm key differentials for this patient',
    history: [],
    allCases: SEED_ALL_CASES,
    settings: { ...DEFAULT_AI_CHAT_SETTINGS, provider: 'gemini', apiKey: 'test-key' },
    caseContext: stemiActiveCtx,
    fetcher: async (url, init) => {
      if (url.includes('europepmc')) return mockJsonResponse(mockChestPainEpmc);
      const parsedBody = JSON.parse(String(init?.body ?? '{}')) as {
        systemInstruction?: { parts?: { text?: string }[] };
        contents?: { parts?: { text?: string }[] }[];
      };
      capturedSystem = parsedBody.systemInstruction?.parts?.[0]?.text ?? '';
      capturedUserPrompt = parsedBody.contents?.[0]?.parts?.[0]?.text ?? '';
      return mockJsonResponse({
        candidates: [
          {
            content: {
              parts: [{ text: '**Differentials to Weigh**\nConsider acute cardiopulmonary causes [1]. Invalid ref [9].' }],
            },
          },
        ],
      });
    },
  });
  eq('Active case Gemini RAG succeeds', activeCaseRag.mode, 'rag_llm');
  check('Active case Gemini prompt contains VISIBLE CASE SNAPSHOT', capturedUserPrompt.includes('VISIBLE CASE SNAPSHOT'));
  check('Active case Gemini system prompt contains NO-SPOILER rules', capturedSystem.includes('NO-SPOILER TUTOR'));
  check('Active case Gemini RAG keeps [1] and strips [9]', activeCaseRag.content.includes('[1]') && !activeCaseRag.content.includes('[9]'));
  check(
    'Active case Gemini RAG excludes active case from sources',
    !(activeCaseRag.sources ?? []).some((s) => s.id === `CASE:${stemi.id}`),
  );

  // 6. Active-case zero-key Evidence Mode uses fallback anchor without returning active case
  const peCase = SEED_ALL_CASES.find((c) => c.id === 'pe-massive')!;
  const peActiveCtx = buildCaseConsultContext({
    caseData: peCase,
    step: 1,
    orderedIds: [],
    revealedReports: {},
    selectedDiagnosisId: null,
    selectedComorbidityIds: [],
    selectedManagementIds: [],
    result: null,
  });
  let epmcSawAnchor = false;
  const activeEvidence = await askMedicalAssistant({
    question: 'Brainstorm key differentials for this patient',
    history: [],
    allCases: SEED_ALL_CASES,
    settings: DEFAULT_AI_CHAT_SETTINGS,
    caseContext: peActiveCtx,
    fetcher: async (url) => {
      if (url.includes('europepmc')) {
        const lower = decodeURIComponent(url).toLowerCase();
        if (lower.includes('collapse') || lower.includes('breathlessness')) {
          epmcSawAnchor = true;
        }
        return mockJsonResponse(mockEpmcPayload);
      }
      return mockJsonResponse({});
    },
  });
  check('Active case Evidence Mode uses fallback anchor in Europe PMC search', epmcSawAnchor);
  check(
    'Active case Evidence Mode never returns active case as local source',
    !(activeEvidence.sources ?? []).some((s) => s.id === `CASE:${peCase.id}`),
  );
}

// ============================================================ Clinical images integrity & validator
const imgDir = path.resolve(process.cwd(), 'assets', 'clinical-images');
const referencedAssetKeys = new Set<string>();
const referencedModalities = new Set<string>();
for (const c of SEED_ALL_CASES) {
  for (const inv of c.investigations) {
    if (!inv.image) continue;
    referencedModalities.add(inv.image.modality);
    if (inv.image.assetKey) {
      const key = inv.image.assetKey;
      check(
        `image assetKey "${key}" exists in manifest`,
        key in CLINICAL_IMAGE_FILES,
      );
      if (key in CLINICAL_IMAGE_FILES) {
        const fileName = CLINICAL_IMAGE_FILES[key as keyof typeof CLINICAL_IMAGE_FILES];
        const fullPath = path.join(imgDir, fileName);
        check(`image file exists on disk: ${fileName}`, fs.existsSync(fullPath));
      }
      referencedAssetKeys.add(key);
    }
  }
}
check('at least 18 unique bundled clinical images used in seed bank', referencedAssetKeys.size >= 18, `got ${referencedAssetKeys.size}`);
for (const mod of ['X-Ray', 'ECG', 'CT', 'Ultrasound', 'Echo', 'Endoscopy'] as const) {
  check(`seed bank covers image modality ${mod}`, referencedModalities.has(mod));
}

// scoring preserves image on testOutcomes
const stemiEval = evaluateCase(stemi, perfectAnswers(stemi));
const ecgOutcome = stemiEval.testOutcomes.find((t) => t.id === 'stemi-ecg');
check('evaluateCase forwards image onto testOutcomes', ecgOutcome?.image?.assetKey === 'stemi-anterior-ecg');

// validator checks image object rules
const validImgCase = clone(EXAMPLE_CUSTOM_CASE) as unknown as Record<string, unknown>;
validImgCase.id = 'img-valid-case';
(validImgCase.investigations as Record<string, unknown>[])[0]!.image = {
  url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/HyperK2014.JPG/1280px-HyperK2014.JPG',
  modality: 'ECG',
  view: '12-lead ECG',
  attribution: 'James Heilman, MD (CC BY-SA 4.0)',
};
check('validator accepts valid remote url image', validateCases([validImgCase], ids).ok);

const badImgModality = clone(validImgCase);
badImgModality.id = 'img-bad-mod';
(badImgModality.investigations as Record<string, unknown>[])[0]!.image = {
  url: 'https://example.com/xray.png',
  modality: 'Telepathy',
};
check('validator rejects invalid image modality', !validateCases([badImgModality], ids).ok);

const badImgEmpty = clone(validImgCase);
badImgEmpty.id = 'img-missing-src';
(badImgEmpty.investigations as Record<string, unknown>[])[0]!.image = {
  modality: 'X-Ray',
};
check('validator rejects image without assetKey or url', !validateCases([badImgEmpty], ids).ok);

const badImgJsUrl = clone(validImgCase);
badImgJsUrl.id = 'img-bad-url';
(badImgJsUrl.investigations as Record<string, unknown>[])[0]!.image = {
  url: 'javascript:alert(1)',
  modality: 'CT',
};
check('validator rejects non-http image url', !validateCases([badImgJsUrl], ids).ok);

// ============================================================ anti-clueing pedagogy checks (all 29 cases)
const antiClueFeedDir = path.resolve(process.cwd(), 'cases-feed');
const feedCases: ClinicalCase[] = [];
for (const entry of fs.readdirSync(antiClueFeedDir)) {
  if (!entry.endsWith('.json')) continue;
  const parsed = JSON.parse(fs.readFileSync(path.join(antiClueFeedDir, entry), 'utf8')) as unknown;
  const validated = validateCases(parsed, ids);
  check(`cases-feed/${entry} validates cleanly`, validated.ok, validated.ok ? '' : validated.errors.slice(0, 3).join(' | '));
  if (validated.ok) feedCases.push(...validated.cases);
}

const ALL_CASES_FOR_AUDIT: readonly ClinicalCase[] = [...SEED_ALL_CASES, EXAMPLE_CUSTOM_CASE, ...feedCases];
eq('anti-clueing audit covers all 29 cases', ALL_CASES_FOR_AUDIT.length, 29);

const MGMT_CLUE_PATTERNS: readonly RegExp[] = [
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

const COMORB_VALUE_LEAK_RE =
  /(BP \d|SBP \d|SpO₂ \d|pH \d|Cr \d|K⁺? \d|Na \d|HbA1c|glucose \d|creatinine \d|lactate \d|score \d|ALT \d|INR \d|8 mm|LVEF ~?\d)/i;

const INV_CLUE_RE =
  /(only if|do not delay|without delaying|before calling|despite |to decide whether|to rule out|to confirm the|in addition to|door-to-|<\s*\d+\s*min|after stabilisation|after seizures|while the patient is|for outpatient|delay steroids|before ct aortogram|before antibiotics|before iv|before ercp|before lumbar puncture|before thrombolysis|non-haemolysed|to evaluate the loose stools|focus on rv|once briefly stabilised)/i;

const DIFF_CLUE_RE = /(Burch–Wartofsky|mild, no cholangitis|medication non-adherence)/i;

for (const c of ALL_CASES_FOR_AUDIT) {
  for (const m of c.management) {
    check(`${c.id}/${m.id}: no management detail leak`, !m.detail || m.detail.trim().length === 0, m.detail);
    for (const re of MGMT_CLUE_PATTERNS) {
      check(`${c.id}/${m.id}: no management clue ${re}`, !re.test(m.label), m.label);
    }
  }
  for (const cm of c.comorbidities) {
    check(`${c.id}/${cm.id}: no comorbidity detail leak`, !cm.detail || cm.detail.trim().length === 0, cm.detail);
    check(`${c.id}/${cm.id}: no comorbidity value leak`, !COMORB_VALUE_LEAK_RE.test(cm.label), cm.label);
  }
  for (const inv of c.investigations) {
    check(`${c.id}/${inv.id}: no investigation clue`, !INV_CLUE_RE.test(inv.name), inv.name);
  }
  for (const diff of c.differentials) {
    check(`${c.id}/${diff.id}: no differential sublabel leak`, !diff.sublabel || diff.sublabel.trim().length === 0, diff.sublabel);
    check(`${c.id}/${diff.id}: no differential label clue`, !DIFF_CLUE_RE.test(diff.label), diff.label);
  }
}

// Specific STEMI regression checks requested by user
const stemiMonitor = stemi.management.find((m) => m.id === 'stemi-monitor');
const stemiO2 = stemi.management.find((m) => m.id === 'stemi-o2');
const stemiNtg = stemi.management.find((m) => m.id === 'stemi-ntg');
eq('stemi-anterior stemi-monitor is essential', stemiMonitor?.value, 'essential');
check('stemi-anterior stemi-monitor does not bundle oxygen', !(stemiMonitor?.label.toLowerCase().includes('oxygen') ?? true));
eq('stemi-anterior stemi-o2 is unnecessary', stemiO2?.value, 'unnecessary');
check('stemi-anterior stemi-ntg omits SBP/90 hint', !(stemiNtg?.label.includes('SBP') ?? true) && !(stemiNtg?.label.includes('90') ?? true));

// ============================================================ Pulse Consult Case Companion (anti-spoiler & context engine)
check('isStandaloneTermQuery detects pulsus paradoxus definition', isStandaloneTermQuery('What does pulsus paradoxus mean?'));
eq('buildClinicalSearchQuery keeps standalone term clean', buildClinicalSearchQuery('What does pulsus paradoxus mean?', 'cardiac tamponade', 'chest pain'), 'pulsus paradoxus');
check('isStandaloneTermQuery detects "don\'t understand" term lookup', isStandaloneTermQuery("I don't understand diaphoresis"));
eq('buildClinicalSearchQuery isolates diaphoresis', buildClinicalSearchQuery("I don't understand diaphoresis", 'ACS', 'syncope'), 'diaphoresis');
check(
  'buildClinicalSearchQuery pulls fallback anchor for deictic brainstorm',
  buildClinicalSearchQuery('Brainstorm key differentials for this patient', undefined, 'Crushing central chest pain radiating to jaw').includes('chest'),
);
check('isStandaloneTermQuery is false for deictic patient question', !isStandaloneTermQuery('What does this ECG show for this patient?'));

// searchLocalCaseBank excludes active/linked cases
eq(
  'searchLocalCaseBank excludes pe-massive when in excludeCaseIds',
  searchLocalCaseBank('management of acute pulmonary embolism', SEED_ALL_CASES, 2, undefined, ['pe-massive']).some((s) => s.id === 'CASE:pe-massive'),
  false,
);

// Step 1–4 active-mode context & anti-spoiler checks across all 26 built-in seed cases
for (const c of SEED_ALL_CASES) {
  const step1Ctx = buildCaseConsultContext({
    caseData: c,
    step: 1,
    orderedIds: [],
    revealedReports: {},
    selectedDiagnosisId: null,
    selectedComorbidityIds: [],
    selectedManagementIds: [],
    result: null,
  });
  eq(`${c.id} step1 stage is active`, step1Ctx.stage, 'active');
  eq(`${c.id} step1 reviewSummary undefined`, step1Ctx.reviewSummary, undefined);
  check(`${c.id} step1 excludeCaseIds includes self`, step1Ctx.excludeCaseIds.includes(c.id));
  if (c.followUp) check(`${c.id} step1 excludeCaseIds includes followUp`, step1Ctx.excludeCaseIds.includes(c.followUp.id));
  if (c.parentCaseId) check(`${c.id} step1 excludeCaseIds includes parentCaseId`, step1Ctx.excludeCaseIds.includes(c.parentCaseId));
  const step1Prompt = buildCaseContextPromptBlock(step1Ctx);
  check(`${c.id} step1 prompt hides explanation`, !step1Prompt.includes(c.explanation));
  if (c.pitfalls[0]) check(`${c.id} step1 prompt hides pitfall`, !step1Prompt.includes(c.pitfalls[0]));
  const step1Anchor = buildCaseEvidenceAnchor(step1Ctx);
  check(`${c.id} step1 anchor is non-empty`, step1Anchor.length > 0);
  check(`${c.id} step1 anchor omits case title`, !step1Anchor.toLowerCase().includes(c.title.toLowerCase()));

  const labInv = c.investigations.find((t) => !t.image);
  const imgInv = c.investigations.find((t) => t.image && t.image.hideReportInitially !== false);
  const orderedForStep2 = [labInv?.id, imgInv?.id].filter((x): x is string => Boolean(x));
  const step2HiddenCtx = buildCaseConsultContext({
    caseData: c,
    step: 2,
    orderedIds: orderedForStep2,
    revealedReports: {},
    selectedDiagnosisId: null,
    selectedComorbidityIds: [],
    selectedManagementIds: [],
    result: null,
  });
  const step2Prompt = buildCaseContextPromptBlock(step2HiddenCtx);
  check(`${c.id} step2 hides un-ordered tests`, step2HiddenCtx.orderedResults.length === orderedForStep2.length);
  check(`${c.id} step2 hides explanation`, !step2Prompt.includes(c.explanation));
  if (c.pitfalls[0]) check(`${c.id} step2 hides pitfall`, !step2Prompt.includes(c.pitfalls[0]));
  if (imgInv) {
    const imgEntry = step2HiddenCtx.orderedResults.find((r) => r.id === imgInv.id);
    eq(`${c.id} unrevealed image awaitingImageInterpretation`, imgEntry?.awaitingImageInterpretation, true);
    eq(`${c.id} unrevealed image omits result`, imgEntry?.result, undefined);
    check(`${c.id} step2 prompt omits unrevealed image report`, !step2Prompt.includes(imgInv.result));

    const step2RevealedCtx = buildCaseConsultContext({
      caseData: c,
      step: 2,
      orderedIds: orderedForStep2,
      revealedReports: { [imgInv.id]: true },
      selectedDiagnosisId: null,
      selectedComorbidityIds: [],
      selectedManagementIds: [],
      result: null,
    });
    const revEntry = step2RevealedCtx.orderedResults.find((r) => r.id === imgInv.id);
    eq(`${c.id} revealed image includes result`, revEntry?.result, imgInv.result);
    check(`${c.id} revealed image clears awaiting flag`, !revEntry?.awaitingImageInterpretation);
  }
}

// Step 5 review mode & quick prompts checks
const stemiReviewRes = buildCaseResult(stemi, perfectAnswers(stemi), null);
const stemiReviewCtx = buildCaseConsultContext({
  caseData: stemi,
  step: 5,
  orderedIds: ['stemi-ecg'],
  revealedReports: {},
  selectedDiagnosisId: stemi.correctDiagnosisId,
  selectedComorbidityIds: [],
  selectedManagementIds: [],
  result: stemiReviewRes,
});
eq('Step 5 review stage', stemiReviewCtx.stage, 'review');
eq('Step 5 review excludeCaseIds empty', stemiReviewCtx.excludeCaseIds.length, 0);
eq(
  'Step 5 review confirmedDiagnosis matches correct label',
  stemiReviewCtx.reviewSummary?.confirmedDiagnosis,
  stemi.differentials.find((d) => d.id === stemi.correctDiagnosisId)?.label,
);
eq('Step 5 review scorePercent matches', stemiReviewCtx.reviewSummary?.scorePercent, stemiReviewRes.breakdown.total);
check(
  'Step 5 prompt uses debrief header',
  buildCaseContextPromptBlock(stemiReviewCtx).includes('COMPLETED CASE DEBRIEF CONTEXT'),
);
check(
  'buildCaseCompanionSystemPrompt switches to debrief rules in review',
  buildCaseCompanionSystemPrompt(stemiReviewCtx).includes('COMPLETED CASE DEBRIEF RULES'),
);
for (const s of [1, 2, 3, 4, 5] as const) {
  const ctx =
    s === 5
      ? stemiReviewCtx
      : buildCaseConsultContext({
          caseData: stemi,
          step: s,
          orderedIds: ['stemi-ecg'],
          revealedReports: {},
          selectedDiagnosisId: null,
          selectedComorbidityIds: [],
          selectedManagementIds: [],
          result: null,
        });
  const qp = getCaseQuickPrompts(ctx);
  eq(`getCaseQuickPrompts step ${s} returns 3 prompts`, qp.length, 3);
  check(`getCaseQuickPrompts step ${s} non-empty`, qp.every((p) => p.tag.trim().length > 0 && p.prompt.trim().length > 0));
}

// ============================================================ cloudSync & backend migration checks
const localSnap = buildCloudProgressSnapshot({
  xp: 240,
  coins: 80,
  lifetimeXp: 240,
  lifetimeCoins: 80,
  streak: { current: 3, longest: 5, lastActiveDate: '2027-01-02', freezes: 1, freezesUsedTotal: 0, frozenDates: ['2026-12-30'] },
  caseResults: {
    'stemi-anterior': {
      caseId: 'stemi-anterior',
      attempts: 1,
      bestScore: 82,
      lastScore: 82,
      bestXp: 90,
      firstCompletedAt: '2027-01-01T10:00:00Z',
      lastPlayedAt: '2027-01-01T10:00:00Z',
      zeroOverTesting: false,
      perfect: false,
      safeManagement: true,
    },
  },
  cardProgress: {},
  cardsReviewedTotal: 5,
  mcqStats: { 'stemi-anterior::m1': { attempts: 2, correct: 1, lastCorrect: true, lastAnsweredAt: '2027-01-01T10:00:00Z' } },
  modules: [{ id: 'mod-1', name: 'Cards', caseIds: ['stemi-anterior'], createdAt: '2027-01-01T00:00:00Z', updatedAt: '2027-01-01T00:00:00Z' }],
  bookmarks: [{ id: 'bm-1', caseId: 'stemi-anterior', caseTitle: 'STEMI', kind: 'keyPoint', text: 'Door to balloon < 90 min', createdAt: '2027-01-01T10:00:00Z' }],
  trophies: { first_case: '2027-01-01T10:00:00Z' },
  league: { tier: 0, weekStart: '2026-12-28', lastResult: null },
  leaguePromotions: 0,
  xpLog: { '2027-01-01': 90 },
  lastPlayedCaseId: 'stemi-anterior',
  recentCaseIds: ['stemi-anterior'],
  ownedCosmetics: ['badge-1'],
  equippedBadge: 'badge-1',
  purchasesCount: 1,
  settings: {
    themeMode: 'dark',
    hapticsEnabled: true,
    dailyGoalXp: 60,
    displayName: 'Dr. Local',
    githubRepo: 'augustcoding/cardiopulse',
    lastGithubSyncAt: null,
    aiChat: {
      provider: 'gemini',
      apiKey: 'SECRET-NEVER-UPLOAD',
      model: 'gemini-flash-latest',
      customEndpoint: '',
    },
  },
});
check(
  'buildCloudProgressSnapshot strictly strips AI API keys',
  !JSON.stringify(localSnap).includes('SECRET-NEVER-UPLOAD') && !('aiChat' in localSnap.settings),
);

const remoteSnap = {
  ...localSnap,
  xp: 310,
  coins: 60,
  cardsReviewedTotal: 9,
  streak: { current: 4, longest: 4, lastActiveDate: '2027-01-03', freezes: 0, freezesUsedTotal: 1, frozenDates: ['2027-01-01'] },
  caseResults: {
    'stemi-anterior': {
      ...localSnap.caseResults['stemi-anterior']!,
      attempts: 2,
      bestScore: 95,
      lastScore: 95,
      lastPlayedAt: '2027-01-02T10:00:00Z',
    },
    'pe-massive': {
      caseId: 'pe-massive',
      attempts: 1,
      bestScore: 76,
      lastScore: 76,
      bestXp: 85,
      firstCompletedAt: '2027-01-02T12:00:00Z',
      lastPlayedAt: '2027-01-02T12:00:00Z',
      zeroOverTesting: true,
      perfect: false,
      safeManagement: true,
    },
  },
  trophies: { first_case: '2027-01-02T00:00:00Z', perfect_steward: '2027-01-02T12:00:00Z' },
  bookmarks: [{ id: 'bm-2', caseId: 'pe-massive', caseTitle: 'PE', kind: 'pitfall' as const, text: 'Avoid delay in shock', createdAt: '2027-01-02T12:00:00Z' }],
  xpLog: { '2027-01-01': 120, '2027-01-02': 85 },
};
const mergedSnap = mergeProgressSnapshots(localSnap, remoteSnap);
eq('mergeProgressSnapshots keeps max XP', mergedSnap.xp, 310);
eq('mergeProgressSnapshots keeps max coins', mergedSnap.coins, 80);
eq('mergeProgressSnapshots keeps max cardsReviewedTotal', mergedSnap.cardsReviewedTotal, 9);
eq('mergeProgressSnapshots keeps bestScore across devices', mergedSnap.caseResults['stemi-anterior']?.bestScore, 95);
check('mergeProgressSnapshots unions caseResults', Boolean(mergedSnap.caseResults['pe-massive']));
eq('mergeProgressSnapshots unions trophies', Object.keys(mergedSnap.trophies).length, 2);
eq('mergeProgressSnapshots keeps earliest trophy unlock', mergedSnap.trophies.first_case, '2027-01-01T10:00:00Z');
eq('mergeProgressSnapshots unions bookmarks', mergedSnap.bookmarks.length, 2);
eq('mergeProgressSnapshots takes max xpLog per day', mergedSnap.xpLog['2027-01-01'], 120);
eq('mergeProgressSnapshots preserves newer streak', mergedSnap.streak.current, 4);
eq('mergeProgressSnapshots preserves max longest streak', mergedSnap.streak.longest, 5);

eq('slugifyCaseId converts title cleanly', slugifyCaseId('Acute Pericarditis: Post-Viral!'), 'acute-pericarditis-post-viral');
const blankTemplate = createBlankCaseTemplate('admin-test-case');
const blankValidation = validateAdminCaseDraft(blankTemplate, ids);
check(
  'createBlankCaseTemplate passes validateAdminCaseDraft cleanly',
  blankValidation.ok,
  [...blankValidation.errors, ...blankValidation.clueIssues].join(' | '),
);
const clueyTemplate = clone(blankTemplate);
clueyTemplate.management[0]!.label = 'Sublingual nitroglycerin only if SBP > 90';
const clueyValidation = validateAdminCaseDraft(clueyTemplate, ids);
check('validateAdminCaseDraft catches anti-clueing leaks', !clueyValidation.ok && clueyValidation.clueIssues.length > 0);
const overwriteValidation = validateAdminCaseDraft(
  { ...blankTemplate, id: stemi.id },
  ids,
  stemi.id,
);
check('validateAdminCaseDraft allows editingCaseId overwrite', overwriteValidation.ok);

const migrationPath = path.resolve(process.cwd(), 'supabase', 'migrations', '001_cardiopulse_backend.sql');
check('Supabase migration file exists', fs.existsSync(migrationPath));
if (fs.existsSync(migrationPath)) {
  const migSql = fs.readFileSync(migrationPath, 'utf8');
  check('migration enables RLS on profiles', /alter table public\.profiles enable row level security/i.test(migSql));
  check('migration enables RLS on user_progress', /alter table public\.user_progress enable row level security/i.test(migSql));
  check('migration enables RLS on cloud_cases', /alter table public\.cloud_cases enable row level security/i.test(migSql));
  check('migration creates clinical-images bucket', migSql.includes("'clinical-images'"));
}

// ============================================================ brand-hygiene check
const BRAND_FORBIDDEN_RE = /\b(atrium|vera\s+health|vera\s+consult|atrium_clone|vera_clone)\b/i;

function collectBrandScanFiles(targetPath: string, out: string[]): void {
  if (!fs.existsSync(targetPath)) return;
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    out.push(targetPath);
    return;
  }
  for (const name of fs.readdirSync(targetPath)) {
    if (name === 'node_modules' || name === 'dist' || name === '.git' || name === '.expo') {
      continue;
    }
    const full = path.join(targetPath, name);
    if (fs.statSync(full).isDirectory()) {
      collectBrandScanFiles(full, out);
    } else if (/\.(ts|tsx|md|yml|yaml|json)$/i.test(name)) {
      out.push(full);
    }
  }
}

const brandScanTargets = ['README.md', 'SPEC.md', 'cases-feed', '.github/workflows', 'src'].map((rel) =>
  path.resolve(process.cwd(), rel),
);
const brandFiles: string[] = [];
for (const t of brandScanTargets) collectBrandScanFiles(t, brandFiles);
check('brand-hygiene scan covers project docs and source files', brandFiles.length >= 60, `got ${brandFiles.length}`);
for (const filePath of brandFiles) {
  const rel = path.relative(process.cwd(), filePath).replace(/\\/g, '/');
  const content = fs.readFileSync(filePath, 'utf8');
  const match = BRAND_FORBIDDEN_RE.exec(content);
  check(`brand-hygiene clean: ${rel}`, match === null, match ? `found "${match[0]}"` : '');
}

void runAsyncConsultTests().then(() => {
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) throw new Error('Self-test failed');
});
