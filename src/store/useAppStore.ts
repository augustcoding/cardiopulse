import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { MAX_FREEZES, STREAK_FREEZE_COST, recordStreakActivity, reconcileStreak } from '@/engine/streaks';
import { addDaysKey, getWeekStartKey, todayKey } from '@/utils/date';
import { COSMETIC_MAP } from '@/data/shop';
import { SEED_CASES, flattenCases } from '@/data/seedCases';
import type { CloudProgressSnapshot } from '@/engine/cloudSync';
import { DEFAULT_GITHUB_REPO, normalizeGithubRepo } from '@/engine/githubSync';
import { DEFAULT_AI_CHAT_SETTINGS } from '@/engine/medicalChat';
import { buildCaseResult } from '@/engine/scoring';
import { rolloverLeague, weeklyXpFromLog } from '@/engine/league';
import { cardKey, newCardProgress, scheduleCard } from '@/engine/spacedRepetition';
import { earnedTrophyIds, type JustCompleted } from '@/engine/trophies';
import type { CaseAnswers, ClinicalCase } from '@/types/case';
import type { AiChatSettings, ChatMessage } from '@/types/chat';
import type {
  Bookmark,
  BookmarkKind,
  CardProgress,
  CaseRecord,
  CaseResult,
  CustomModule,
  LeagueLastResult,
  LeagueState,
  McqStat,
  ReviewRating,
  Settings,
  StreakState,
} from '@/types/progress';

export const STORE_KEY = 'cardiopulse-store-v1';
export const DAILY_GOAL_OPTIONS = [30, 60, 100, 150] as const;
export const MAX_DISPLAY_NAME = 28;
export const MAX_CHAT_MESSAGES = 40;

export interface TimeSyncSummary {
  streak: StreakState;
  freezesConsumed: number;
  streakBroken: boolean;
  leagueResult: LeagueLastResult | null;
  coinsAwarded: number;
}

export interface BookmarkInput {
  id: string;
  caseId: string;
  caseTitle: string;
  kind: BookmarkKind;
  text: string;
}

export interface PurchaseResult {
  ok: boolean;
  reason?: string;
}

interface DataState {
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
  customCases: ClinicalCase[];
  cloudCases: ClinicalCase[];
  lastCloudSyncAt: string | null;
  lastPlayedCaseId: string | null;
  recentCaseIds: string[];
  ownedCosmetics: string[];
  equippedBadge: string | null;
  purchasesCount: number;
  chatMessages: ChatMessage[];
  settings: Settings;
}

export interface AppStore extends DataState {
  hydrated: boolean;

  // selectors
  getAllCases: () => ClinicalCase[];
  getCaseById: (id: string) => ClinicalCase | undefined;
  getOwnedCaseIds: () => string[];

  // lifecycle
  syncWithClock: (now?: Date) => TimeSyncSummary;

  // learning actions
  recordCaseAttempt: (caseData: ClinicalCase, answers: CaseAnswers, now?: Date) => CaseResult;
  reviewCard: (caseId: string, cardId: string, rating: ReviewRating, now?: Date) => CardProgress;
  answerMcq: (caseId: string, mcqId: string, correct: boolean, now?: Date) => void;
  toggleBookmark: (input: BookmarkInput) => boolean;
  createModule: (name: string, caseIds: string[]) => CustomModule;
  updateModule: (id: string, patch: { name?: string; caseIds?: string[] }) => void;
  deleteModule: (id: string) => void;

  // economy
  buyStreakFreeze: () => PurchaseResult;
  buyCosmetic: (id: string) => PurchaseResult;
  equipBadge: (id: string | null) => void;

  // case bank & cloud sync
  addCustomCases: (cases: ClinicalCase[]) => void;
  removeCustomCase: (id: string) => void;
  setCloudCases: (cases: ClinicalCase[]) => void;
  applyCloudProgress: (snapshot: CloudProgressSnapshot, syncedAtIso?: string) => void;

  // settings & reset
  setThemeMode: (mode: Settings['themeMode']) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setDailyGoalXp: (xp: number) => void;
  setDisplayName: (name: string) => void;
  setGithubRepo: (repo: string) => boolean;
  markGithubSynced: (iso?: string) => void;
  setAiChatSettings: (patch: Partial<AiChatSettings>) => void;
  appendChatMessages: (messages: ChatMessage[]) => void;
  clearChatMessages: () => void;
  resetProgress: () => void;

  // trophies
  evaluateTrophies: (justCompleted?: JustCompleted) => string[];
}

export function createInitialData(): DataState {
  return {
    xp: 0,
    coins: 0,
    lifetimeXp: 0,
    lifetimeCoins: 0,
    streak: { current: 0, longest: 0, lastActiveDate: null, freezes: 0, freezesUsedTotal: 0, frozenDates: [] },
    caseResults: {},
    cardProgress: {},
    cardsReviewedTotal: 0,
    mcqStats: {},
    modules: [],
    bookmarks: [],
    trophies: {},
    league: { tier: 0, weekStart: null, lastResult: null },
    leaguePromotions: 0,
    xpLog: {},
    customCases: [],
    cloudCases: [],
    lastCloudSyncAt: null,
    lastPlayedCaseId: null,
    recentCaseIds: [],
    ownedCosmetics: [],
    equippedBadge: null,
    purchasesCount: 0,
    chatMessages: [],
    settings: {
      themeMode: 'system',
      hapticsEnabled: true,
      dailyGoalXp: 60,
      displayName: 'Dr. Jordan Lee',
      githubRepo: DEFAULT_GITHUB_REPO,
      lastGithubSyncAt: null,
      aiChat: { ...DEFAULT_AI_CHAT_SETTINGS },
    },
  };
}

function pruneXpLog(xpLog: Record<string, number>, now: Date): Record<string, number> {
  const cutoff = addDaysKey(todayKey(now), -60);
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(xpLog)) {
    if (key >= cutoff && value > 0) out[key] = value;
  }
  return out;
}

interface TimeSyncComputation {
  streak: StreakState;
  league: LeagueState;
  xpLog: Record<string, number>;
  coins: number;
  lifetimeCoins: number;
  leaguePromotions: number;
  freezesConsumed: number;
  streakBroken: boolean;
  leagueResult: LeagueLastResult | null;
  coinsAwarded: number;
  changed: boolean;
}

function computeTimeSync(s: DataState, now: Date): TimeSyncComputation {
  const rec = reconcileStreak(s.streak, now);
  const currentWeek = getWeekStartKey(now);
  const xpLog = pruneXpLog(s.xpLog, now);
  const xpLogChanged = Object.keys(xpLog).length !== Object.keys(s.xpLog).length;

  let league = s.league;
  let coins = s.coins;
  let lifetimeCoins = s.lifetimeCoins;
  let leaguePromotions = s.leaguePromotions;
  let leagueResult: LeagueLastResult | null = null;
  let coinsAwarded = 0;

  if (league.weekStart !== currentWeek) {
    const prevWeek = league.weekStart;
    const previousWeekXp = prevWeek ? weeklyXpFromLog(s.xpLog, prevWeek) : 0;
    const roll = rolloverLeague({
      previousWeekStart: prevWeek,
      tier: league.tier,
      previousWeekXp,
      currentWeekStart: currentWeek,
    });
    league = {
      tier: roll.tier,
      weekStart: roll.weekStart,
      lastResult: roll.lastResult ?? league.lastResult,
    };
    if (roll.lastResult) {
      leagueResult = roll.lastResult;
      coinsAwarded = roll.rewardCoins;
      coins += coinsAwarded;
      lifetimeCoins += coinsAwarded;
      if (roll.promoted) leaguePromotions += 1;
    }
  }

  const changed =
    rec.changed || league !== s.league || xpLogChanged || coins !== s.coins || leaguePromotions !== s.leaguePromotions;

  return {
    streak: rec.state,
    league,
    xpLog,
    coins,
    lifetimeCoins,
    leaguePromotions,
    freezesConsumed: rec.freezesConsumed,
    streakBroken: rec.broken,
    leagueResult,
    coinsAwarded,
    changed,
  };
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      ...createInitialData(),
      hydrated: false,

      // ------------------------------------------------------------------ selectors
      getAllCases: () => selectAllCases(get().customCases, get().cloudCases),
      getCaseById: (id) => get().getAllCases().find((c) => c.id === id),
      getOwnedCaseIds: () => get().getAllCases().map((c) => c.id),

      // ------------------------------------------------------------------ lifecycle
      syncWithClock: (now = new Date()) => {
        const s = get();
        const synced = computeTimeSync(s, now);
        if (synced.changed) {
          set({
            streak: synced.streak,
            league: synced.league,
            xpLog: synced.xpLog,
            coins: synced.coins,
            lifetimeCoins: synced.lifetimeCoins,
            leaguePromotions: synced.leaguePromotions,
          });
        }
        if (synced.leagueResult) {
          get().evaluateTrophies();
        }
        return {
          streak: synced.streak,
          freezesConsumed: synced.freezesConsumed,
          streakBroken: synced.streakBroken,
          leagueResult: synced.leagueResult,
          coinsAwarded: synced.coinsAwarded,
        };
      },

      // ------------------------------------------------------------------ case completion
      recordCaseAttempt: (caseData, answers, now = new Date()) => {
        const s = get();
        const synced = computeTimeSync(s, now);
        const previous = s.caseResults[caseData.id];
        const previousBest = previous ? previous.bestScore : null;

        const result = buildCaseResult(caseData, answers, previousBest);
        const score = result.breakdown.total;
        const streakResult = recordStreakActivity(synced.streak, now);

        const today = todayKey(now);
        const iso = now.toISOString();
        const xpLog: Record<string, number> = { ...synced.xpLog, [today]: (synced.xpLog[today] ?? 0) + result.xpEarned };

        const record: CaseRecord = previous
          ? {
              ...previous,
              attempts: previous.attempts + 1,
              bestScore: Math.max(previous.bestScore, score),
              lastScore: score,
              bestXp: Math.max(previous.bestXp, result.xpEarned),
              lastPlayedAt: iso,
              zeroOverTesting: previous.zeroOverTesting || result.breakdown.zeroOverTesting,
              perfect: previous.perfect || result.breakdown.perfect,
              safeManagement: previous.safeManagement || result.breakdown.safeManagement,
            }
          : {
              caseId: caseData.id,
              attempts: 1,
              bestScore: score,
              lastScore: score,
              bestXp: result.xpEarned,
              firstCompletedAt: iso,
              lastPlayedAt: iso,
              zeroOverTesting: result.breakdown.zeroOverTesting,
              perfect: result.breakdown.perfect,
              safeManagement: result.breakdown.safeManagement,
            };

        // Completing a case unlocks its flashcards for spaced repetition (due today).
        const cardProgress: Record<string, CardProgress> = { ...s.cardProgress };
        for (const fc of caseData.flashcards) {
          const key = cardKey(caseData.id, fc.id);
          if (!cardProgress[key]) {
            cardProgress[key] = newCardProgress(caseData.id, fc.id, today);
          }
        }

        const recentCaseIds = [caseData.id, ...s.recentCaseIds.filter((id) => id !== caseData.id)].slice(0, 10);

        set({
          streak: streakResult.state,
          league: synced.league,
          xpLog,
          coins: synced.coins + result.coinsEarned,
          lifetimeCoins: synced.lifetimeCoins + result.coinsEarned,
          leaguePromotions: synced.leaguePromotions,
          xp: s.xp + result.xpEarned,
          lifetimeXp: s.lifetimeXp + result.xpEarned,
          caseResults: { ...s.caseResults, [caseData.id]: record },
          cardProgress,
          recentCaseIds,
          lastPlayedCaseId: caseData.id,
        });

        result.streakAfter = streakResult.state.current;
        const newTrophies = get().evaluateTrophies({ caseId: caseData.id, score, previousBest });
        result.newTrophies = newTrophies;
        return result;
      },

      // ------------------------------------------------------------------ flashcards
      reviewCard: (caseId, cardId, rating, now = new Date()) => {
        const s = get();
        const key = cardKey(caseId, cardId);
        const previous = s.cardProgress[key];
        const next = scheduleCard(previous, caseId, cardId, rating, now);
        set({
          cardProgress: { ...s.cardProgress, [key]: next },
          cardsReviewedTotal: s.cardsReviewedTotal + 1,
        });
        get().evaluateTrophies();
        return next;
      },

      // ------------------------------------------------------------------ MCQs
      answerMcq: (caseId, mcqId, correct, now = new Date()) => {
        const s = get();
        const key = cardKey(caseId, mcqId);
        const previous = s.mcqStats[key];
        const next: McqStat = {
          attempts: (previous?.attempts ?? 0) + 1,
          correct: (previous?.correct ?? 0) + (correct ? 1 : 0),
          lastCorrect: correct,
          lastAnsweredAt: now.toISOString(),
        };
        set({ mcqStats: { ...s.mcqStats, [key]: next } });
        get().evaluateTrophies();
      },

      // ------------------------------------------------------------------ bookmarks
      toggleBookmark: (input) => {
        const s = get();
        const exists = s.bookmarks.some((b) => b.id === input.id);
        if (exists) {
          set({ bookmarks: s.bookmarks.filter((b) => b.id !== input.id) });
          return false;
        }
        const bookmark: Bookmark = {
          id: input.id,
          caseId: input.caseId,
          caseTitle: input.caseTitle,
          kind: input.kind,
          text: input.text,
          createdAt: new Date().toISOString(),
        };
        set({ bookmarks: [bookmark, ...s.bookmarks] });
        get().evaluateTrophies();
        return true;
      },

      // ------------------------------------------------------------------ custom modules
      createModule: (name, caseIds) => {
        const s = get();
        const nowIso = new Date().toISOString();
        const uniqueIds = Array.from(new Set(caseIds));
        const mod: CustomModule = {
          id: newId('mod'),
          name: name.trim(),
          caseIds: uniqueIds,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        set({ modules: [mod, ...s.modules] });
        get().evaluateTrophies();
        return mod;
      },

      updateModule: (id, patch) => {
        const s = get();
        const nowIso = new Date().toISOString();
        set({
          modules: s.modules.map((m) =>
            m.id === id
              ? {
                  ...m,
                  name: patch.name !== undefined ? patch.name.trim() : m.name,
                  caseIds: patch.caseIds !== undefined ? Array.from(new Set(patch.caseIds)) : m.caseIds,
                  updatedAt: nowIso,
                }
              : m,
          ),
        });
      },

      deleteModule: (id) => {
        set({ modules: get().modules.filter((m) => m.id !== id) });
      },

      // ------------------------------------------------------------------ economy
      buyStreakFreeze: () => {
        const s = get();
        if (s.streak.freezes >= MAX_FREEZES) {
          return { ok: false, reason: `You can hold at most ${MAX_FREEZES} streak freezes.` };
        }
        if (s.coins < STREAK_FREEZE_COST) {
          return { ok: false, reason: `You need ${STREAK_FREEZE_COST - s.coins} more coins.` };
        }
        set({
          coins: s.coins - STREAK_FREEZE_COST,
          streak: { ...s.streak, freezes: s.streak.freezes + 1 },
          purchasesCount: s.purchasesCount + 1,
        });
        get().evaluateTrophies();
        return { ok: true };
      },

      buyCosmetic: (id) => {
        const s = get();
        const item = COSMETIC_MAP[id];
        if (!item) return { ok: false, reason: 'Unknown shop item.' };
        if (s.ownedCosmetics.includes(id)) return { ok: false, reason: 'You already own this badge.' };
        if (s.coins < item.price) {
          return { ok: false, reason: `You need ${item.price - s.coins} more coins.` };
        }
        set({
          coins: s.coins - item.price,
          ownedCosmetics: [...s.ownedCosmetics, id],
          equippedBadge: id,
          purchasesCount: s.purchasesCount + 1,
        });
        get().evaluateTrophies();
        return { ok: true };
      },

      equipBadge: (id) => {
        const s = get();
        if (id !== null && !s.ownedCosmetics.includes(id)) return;
        set({ equippedBadge: id });
      },

      // ------------------------------------------------------------------ case bank & cloud sync
      addCustomCases: (cases) => {
        set({ customCases: [...get().customCases, ...cases] });
        get().evaluateTrophies();
      },

      setCloudCases: (cases) => {
        set({ cloudCases: cases });
        get().evaluateTrophies();
      },

      applyCloudProgress: (snapshot, syncedAtIso = new Date().toISOString()) => {
        const s = get();
        set({
          xp: snapshot.xp,
          coins: snapshot.coins,
          lifetimeXp: snapshot.lifetimeXp,
          lifetimeCoins: snapshot.lifetimeCoins,
          streak: snapshot.streak,
          caseResults: snapshot.caseResults,
          cardProgress: snapshot.cardProgress,
          cardsReviewedTotal: snapshot.cardsReviewedTotal,
          mcqStats: snapshot.mcqStats,
          modules: snapshot.modules,
          bookmarks: snapshot.bookmarks,
          trophies: snapshot.trophies,
          league: snapshot.league,
          leaguePromotions: snapshot.leaguePromotions,
          xpLog: snapshot.xpLog,
          lastPlayedCaseId: snapshot.lastPlayedCaseId,
          recentCaseIds: snapshot.recentCaseIds,
          ownedCosmetics: snapshot.ownedCosmetics,
          equippedBadge: snapshot.equippedBadge,
          purchasesCount: snapshot.purchasesCount,
          lastCloudSyncAt: syncedAtIso,
          settings: {
            ...s.settings,
            themeMode: snapshot.settings.themeMode,
            hapticsEnabled: snapshot.settings.hapticsEnabled,
            dailyGoalXp: snapshot.settings.dailyGoalXp,
            displayName: snapshot.settings.displayName || s.settings.displayName,
            githubRepo: snapshot.settings.githubRepo || s.settings.githubRepo,
          },
        });
        get().syncWithClock();
        get().evaluateTrophies();
      },

      removeCustomCase: (id) => {
        const s = get();
        const root = s.customCases.find((c) => c.id === id);
        if (!root) return;
        const removedIds = new Set<string>([root.id]);
        if (root.followUp) removedIds.add(root.followUp.id);

        const caseResults = { ...s.caseResults };
        const cardProgress = { ...s.cardProgress };
        const mcqStats = { ...s.mcqStats };
        for (const rid of removedIds) {
          delete caseResults[rid];
          const prefix = `${rid}::`;
          for (const key of Object.keys(cardProgress)) {
            if (cardProgress[key]?.caseId === rid) delete cardProgress[key];
          }
          for (const key of Object.keys(mcqStats)) {
            if (key.startsWith(prefix)) delete mcqStats[key];
          }
        }

        const modules = s.modules
          .map((m) => ({ ...m, caseIds: m.caseIds.filter((cid) => !removedIds.has(cid)) }))
          .filter((m) => m.caseIds.length > 0);

        set({
          customCases: s.customCases.filter((c) => c.id !== id),
          caseResults,
          cardProgress,
          mcqStats,
          modules,
          bookmarks: s.bookmarks.filter((b) => !removedIds.has(b.caseId)),
          lastPlayedCaseId: s.lastPlayedCaseId !== null && removedIds.has(s.lastPlayedCaseId) ? null : s.lastPlayedCaseId,
          recentCaseIds: s.recentCaseIds.filter((cid) => !removedIds.has(cid)),
        });
      },

      // ------------------------------------------------------------------ settings
      setThemeMode: (mode) => set({ settings: { ...get().settings, themeMode: mode } }),
      setHapticsEnabled: (enabled) => set({ settings: { ...get().settings, hapticsEnabled: enabled } }),
      setDailyGoalXp: (xp) => set({ settings: { ...get().settings, dailyGoalXp: Math.max(10, Math.round(xp)) } }),
      setDisplayName: (name) => {
        const cleaned = name.trim().slice(0, MAX_DISPLAY_NAME);
        set({ settings: { ...get().settings, displayName: cleaned.length > 0 ? cleaned : 'Clinician' } });
      },
      setGithubRepo: (repo) => {
        const normalized = normalizeGithubRepo(repo);
        if (!normalized) return false;
        set({ settings: { ...get().settings, githubRepo: normalized } });
        return true;
      },
      markGithubSynced: (iso = new Date().toISOString()) => {
        set({ settings: { ...get().settings, lastGithubSyncAt: iso } });
      },
      setAiChatSettings: (patch) => {
        const s = get();
        set({
          settings: {
            ...s.settings,
            aiChat: {
              ...s.settings.aiChat,
              ...patch,
            },
          },
        });
      },
      appendChatMessages: (messages) => {
        if (messages.length === 0) return;
        const next = [...get().chatMessages, ...messages].slice(-MAX_CHAT_MESSAGES);
        set({ chatMessages: next });
      },
      clearChatMessages: () => {
        set({ chatMessages: [] });
      },

      resetProgress: () => {
        const s = get();
        const fresh = createInitialData();
        set({
          xp: fresh.xp,
          coins: fresh.coins,
          lifetimeXp: fresh.lifetimeXp,
          lifetimeCoins: fresh.lifetimeCoins,
          streak: fresh.streak,
          caseResults: fresh.caseResults,
          cardProgress: fresh.cardProgress,
          cardsReviewedTotal: fresh.cardsReviewedTotal,
          mcqStats: fresh.mcqStats,
          modules: fresh.modules,
          bookmarks: fresh.bookmarks,
          trophies: fresh.trophies,
          league: fresh.league,
          leaguePromotions: fresh.leaguePromotions,
          xpLog: fresh.xpLog,
          lastPlayedCaseId: fresh.lastPlayedCaseId,
          recentCaseIds: fresh.recentCaseIds,
          ownedCosmetics: fresh.ownedCosmetics,
          equippedBadge: fresh.equippedBadge,
          purchasesCount: fresh.purchasesCount,
          // keep imported cases, cloud cases, chat history, and user settings
          customCases: s.customCases,
          cloudCases: s.cloudCases,
          lastCloudSyncAt: s.lastCloudSyncAt,
          chatMessages: s.chatMessages,
          settings: s.settings,
        });
        get().syncWithClock();
      },

      // ------------------------------------------------------------------ trophies
      evaluateTrophies: (justCompleted) => {
        const s = get();
        const allCases = selectAllCases(s.customCases, s.cloudCases);
        let mcqsCorrect = 0;
        let mcqsAnswered = 0;
        for (const stat of Object.values(s.mcqStats)) {
          mcqsCorrect += stat.correct;
          mcqsAnswered += stat.attempts;
        }
        const earned = earnedTrophyIds({
          allCases,
          seedRootCases: SEED_CASES,
          records: s.caseResults,
          streak: s.streak,
          cardsReviewed: s.cardsReviewedTotal,
          mcqsCorrect,
          mcqsAnswered,
          modulesCount: s.modules.length,
          purchasesCount: s.purchasesCount,
          promotionsCount: s.leaguePromotions,
          bookmarksCount: s.bookmarks.length,
          ...(justCompleted !== undefined ? { justCompleted } : {}),
        });
        const newly = earned.filter((id) => s.trophies[id] === undefined);
        if (newly.length === 0) return [];
        const iso = new Date().toISOString();
        const trophies = { ...s.trophies };
        for (const id of newly) trophies[id] = iso;
        set({ trophies });
        return newly;
      },
    }),
    {
      name: STORE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<AppStore>;
        const persistedSettings = (persisted.settings ?? {}) as Partial<Settings>;
        return {
          ...currentState,
          ...persisted,
          cloudCases: Array.isArray(persisted.cloudCases) ? persisted.cloudCases : currentState.cloudCases,
          lastCloudSyncAt: typeof persisted.lastCloudSyncAt === 'string' ? persisted.lastCloudSyncAt : currentState.lastCloudSyncAt,
          chatMessages: Array.isArray(persisted.chatMessages) ? persisted.chatMessages : currentState.chatMessages,
          settings: {
            ...currentState.settings,
            ...persistedSettings,
            aiChat: {
              ...currentState.settings.aiChat,
              ...(persistedSettings.aiChat ?? {}),
            },
          },
        };
      },
      partialize: (state) => {
        // Only serialisable data fields are persisted (never actions or `hydrated`).
        const {
          xp,
          coins,
          lifetimeXp,
          lifetimeCoins,
          streak,
          caseResults,
          cardProgress,
          cardsReviewedTotal,
          mcqStats,
          modules,
          bookmarks,
          trophies,
          league,
          leaguePromotions,
          xpLog,
          customCases,
          cloudCases,
          lastCloudSyncAt,
          lastPlayedCaseId,
          recentCaseIds,
          ownedCosmetics,
          equippedBadge,
          purchasesCount,
          chatMessages,
          settings,
        } = state;
        return {
          xp,
          coins,
          lifetimeXp,
          lifetimeCoins,
          streak,
          caseResults,
          cardProgress,
          cardsReviewedTotal,
          mcqStats,
          modules,
          bookmarks,
          trophies,
          league,
          leaguePromotions,
          xpLog,
          customCases,
          cloudCases,
          lastCloudSyncAt,
          lastPlayedCaseId,
          recentCaseIds,
          ownedCosmetics,
          equippedBadge,
          purchasesCount,
          chatMessages,
          settings,
        };
      },
      onRehydrateStorage: () => (_state, error) => {
        if (error) {
          console.warn('[CardioPulse] Failed to restore saved progress:', error);
        }
        useAppStore.setState({ hydrated: true });
        try {
          useAppStore.getState().syncWithClock();
        } catch (e) {
          console.warn('[CardioPulse] Time sync failed after hydration:', e);
        }
      },
    },
  ),
);

/** Flattened deduplicated case list: seed → cloud → local custom cases. */
export function selectAllCases(
  customCases: readonly ClinicalCase[],
  cloudCases: readonly ClinicalCase[] = [],
): ClinicalCase[] {
  const seen = new Set<string>();
  const roots: ClinicalCase[] = [];
  for (const c of [...SEED_CASES, ...cloudCases, ...customCases]) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    roots.push(c);
  }
  return flattenCases(roots);
}

/** Memoized hook returning every case (seed + cloud + custom + follow-ups). */
export function useAllCases(): ClinicalCase[] {
  const customCases = useAppStore((s) => s.customCases);
  const cloudCases = useAppStore((s) => s.cloudCases);
  return useMemo(() => selectAllCases(customCases, cloudCases), [customCases, cloudCases]);
}

/** Memoized hook returning all root cases (excluding nested follow-ups). */
export function useRootCases(): ClinicalCase[] {
  const allCases = useAllCases();
  return useMemo(() => allCases.filter((c) => c.isFollowUp !== true), [allCases]);
}
