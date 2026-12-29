import type { LeagueLastResult, LeagueOutcome } from '@/types/progress';
import { addDaysKey, fromDateKey } from '@/utils/date';
import { hashString, mulberry32 } from '@/utils/random';

/**
 * Offline weekly league simulation.
 * 15 members: the user plus 14 deterministic simulated peers whose weekly XP
 * targets and earning pace are derived from the week start date and league tier.
 * No network is involved; the table is recomputed from local data on each render.
 */

export interface LeagueTier {
  id: string;
  name: string;
  blurb: string;
  /** Weekly XP range used to generate simulated peers. */
  minBotXp: number;
  maxBotXp: number;
  /** Ionicons glyph. */
  icon: string;
  /** Colours resolved in the UI layer. */
  accent: string;
  accentSoft: string;
}

export const LEAGUE_TIERS: readonly LeagueTier[] = [
  {
    id: 'bronze',
    name: 'Bronze League',
    blurb: 'New to the league — establish your weekly learning habit.',
    minBotXp: 20,
    maxBotXp: 230,
    icon: 'shield-outline',
    accent: '#B45309',
    accentSoft: '#FEF3C7',
  },
  {
    id: 'silver',
    name: 'Silver League',
    blurb: 'Consistent learners who study several days a week.',
    minBotXp: 110,
    maxBotXp: 420,
    icon: 'shield-half-outline',
    accent: '#475569',
    accentSoft: '#E2E8F0',
  },
  {
    id: 'gold',
    name: 'Gold League',
    blurb: 'Dedicated clinicians pushing breadth and mastery.',
    minBotXp: 260,
    maxBotXp: 700,
    icon: 'shield-checkmark-outline',
    accent: '#A16207',
    accentSoft: '#FEF9C3',
  },
  {
    id: 'diamond',
    name: 'Diamond League',
    blurb: 'The top tier — elite clinical reasoning week in, week out.',
    minBotXp: 480,
    maxBotXp: 1100,
    icon: 'diamond-outline',
    accent: '#0369A1',
    accentSoft: '#E0F2FE',
  },
];

export const LEAGUE_SIZE = 15;
export const BOT_COUNT = LEAGUE_SIZE - 1;
export const PROMOTION_SPOTS = 3;
export const DEMOTION_SPOTS = 3;

const BOT_NAMES: readonly string[] = [
  'Dr. A. Okafor',
  'Dr. L. Martínez',
  'Dr. S. Chen',
  'Dr. R. Patel',
  'Dr. E. Novák',
  'Dr. M. Haddad',
  'Dr. J. Kim',
  'Dr. T. Nguyen',
  'Dr. K. Osei',
  'Dr. P. Silva',
  'Dr. N. Rossi',
  'Dr. H. Tanaka',
  'Dr. F. Diallo',
  'Dr. C. Murphy',
  'Dr. I. Petrov',
  'Dr. Y. Cohen',
  'Dr. B. Andersson',
  'Dr. D. Kowalski',
  'Dr. G. Mensah',
  'Dr. V. Ramírez',
  'Dr. Z. Rahman',
  'Dr. O. Adeyemi',
  'Dr. W. Zhang',
  'Dr. S. Ivanova',
  'Dr. A. Costa',
  'Dr. M. Yamamoto',
  'Dr. R. Singh',
  'Dr. E. Fischer',
  'Dr. L. Dubois',
  'Dr. K. Mwangi',
  'Dr. P. Papadopoulos',
  'Dr. N. Al-Sayed',
  'Dr. T. Brennan',
  'Dr. C. Mendoza',
  'Dr. A. Lindqvist',
  'Dr. J. Ferreira',
  'Dr. H. Aziz',
  'Dr. B. Thompson',
  'Dr. D. Park',
  'Dr. S. Bhandari',
];

const AVATAR_COLORS: readonly string[] = [
  '#0F766E',
  '#4338CA',
  '#B45309',
  '#BE123C',
  '#0369A1',
  '#6D28D9',
  '#15803D',
  '#C2410C',
  '#0E7490',
  '#9F1239',
];

export function tierIndex(tier: number): number {
  return Math.min(LEAGUE_TIERS.length - 1, Math.max(0, tier));
}

export function getLeagueTier(tier: number): LeagueTier {
  return LEAGUE_TIERS[tierIndex(tier)] ?? LEAGUE_TIERS[0]!;
}

interface BotProfile {
  id: string;
  name: string;
  color: string;
  targetXp: number;
  /** Fraction of the week before the bot starts earning XP (0–0.45). */
  startDelay: number;
  /** >1 = back-loaded earner, <1 = fast starter. */
  pace: number;
}

function buildBotProfiles(weekStart: string, tier: number): BotProfile[] {
  const tierDef = getLeagueTier(tier);
  const rng = mulberry32(hashString(`${weekStart}#tier${tierIndex(tier)}`));

  // Shuffle names deterministically so each week feels like a fresh cohort.
  const names = [...BOT_NAMES];
  for (let i = names.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = names[i];
    const b = names[j];
    if (a !== undefined && b !== undefined) {
      names[i] = b;
      names[j] = a;
    }
  }

  const profiles: BotProfile[] = [];
  for (let i = 0; i < BOT_COUNT; i += 1) {
    // Spread targets across the tier band with a bias toward the middle.
    const spread = (rng() + rng()) / 2; // 0..1, bell-ish
    const targetXp = Math.round(tierDef.minBotXp + spread * (tierDef.maxBotXp - tierDef.minBotXp));
    const startDelay = rng() < 0.2 ? 0.25 + rng() * 0.25 : rng() * 0.12;
    const pace = 0.75 + rng() * 0.6;
    profiles.push({
      id: `bot-${weekStart}-${i}`,
      name: names[i] ?? `Dr. Peer ${i + 1}`,
      color: AVATAR_COLORS[Math.floor(rng() * AVATAR_COLORS.length)] ?? '#0F766E',
      targetXp,
      startDelay,
      pace,
    });
  }
  return profiles;
}

function botXpAt(profile: BotProfile, weekStart: string, at: Date): number {
  const start = fromDateKey(weekStart).getTime();
  const end = fromDateKey(addDaysKey(weekStart, 7)).getTime();
  const total = end - start;
  if (total <= 0) return 0;
  const t = Math.min(1, Math.max(0, (at.getTime() - start) / total));
  const span = 1 - profile.startDelay;
  if (span <= 0 || t <= profile.startDelay) return 0;
  const p = Math.min(1, (t - profile.startDelay) / span);
  return Math.round(profile.targetXp * Math.pow(p, profile.pace));
}

export interface LeagueMember {
  id: string;
  name: string;
  xp: number;
  rank: number;
  isUser: boolean;
  color: string;
  /** Weekly target for bots (not shown for the user). */
  isBot: boolean;
}

export interface LeagueTable {
  weekStart: string;
  tier: number;
  tierDef: LeagueTier;
  members: LeagueMember[];
  userRank: number;
  userXp: number;
  total: number;
  promotionZone: boolean;
  demotionZone: boolean;
}

export interface LeagueTableInput {
  weekStart: string;
  tier: number;
  userXp: number;
  now: Date;
}

/** Builds the sorted league table for the given week and moment in time. */
export function buildLeagueTable({ weekStart, tier, userXp, now }: LeagueTableInput): LeagueTable {
  const tierDef = getLeagueTier(tier);
  const bots = buildBotProfiles(weekStart, tier);
  const rows: Omit<LeagueMember, 'rank'>[] = bots.map((b) => ({
    id: b.id,
    name: b.name,
    xp: botXpAt(b, weekStart, now),
    isUser: false,
    color: b.color,
    isBot: true,
  }));
  rows.push({
    id: 'user',
    name: 'You',
    xp: Math.max(0, Math.round(userXp)),
    isUser: true,
    color: '#0F766E',
    isBot: false,
  });

  rows.sort((a, b) => {
    if (b.xp !== a.xp) return b.xp - a.xp;
    if (a.isUser) return -1;
    if (b.isUser) return 1;
    return a.id.localeCompare(b.id);
  });

  const members: LeagueMember[] = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  const user = members.find((m) => m.isUser);
  const userRank = user?.rank ?? members.length;
  const total = members.length;

  return {
    weekStart,
    tier: tierIndex(tier),
    tierDef,
    members,
    userRank,
    userXp: Math.max(0, Math.round(userXp)),
    total,
    promotionZone: userRank <= PROMOTION_SPOTS,
    demotionZone: userRank > total - DEMOTION_SPOTS,
  };
}

export interface LeagueRolloverInput {
  /** Previous stored week start (may be null on first launch). */
  previousWeekStart: string | null;
  tier: number;
  /** XP earned by the user in the previous week. */
  previousWeekXp: number;
  /** Current week start (Monday) at the time of sync. */
  currentWeekStart: string;
}

export interface LeagueRolloverResult {
  /** Tier to use for the new week. */
  tier: number;
  /** Week start stored after rollover. */
  weekStart: string;
  /** Result of the finished week, or null when no week finished. */
  lastResult: LeagueLastResult | null;
  /** Coins awarded for the finished week. */
  rewardCoins: number;
  /** True if the league tier changed (promotion or demotion). */
  promoted: boolean;
  demoted: boolean;
}

/**
 * Evaluates the finished week (if the calendar week has advanced) and returns
 * the league state for the new week.
 */
export function rolloverLeague(input: LeagueRolloverInput): LeagueRolloverResult {
  const { previousWeekStart, tier, previousWeekXp, currentWeekStart } = input;

  // First ever sync, or clock moved backwards: just anchor the current week.
  if (previousWeekStart === null || previousWeekStart > currentWeekStart) {
    return { tier: tierIndex(tier), weekStart: currentWeekStart, lastResult: null, rewardCoins: 0, promoted: false, demoted: false };
  }

  if (previousWeekStart === currentWeekStart) {
    return { tier: tierIndex(tier), weekStart: previousWeekStart, lastResult: null, rewardCoins: 0, promoted: false, demoted: false };
  }

  // The previous week has finished. Evaluate it at the very end of that week.
  const weekEnd = fromDateKey(addDaysKey(previousWeekStart, 7));
  const table = buildLeagueTable({
    weekStart: previousWeekStart,
    tier,
    userXp: previousWeekXp,
    now: new Date(weekEnd.getTime() - 1),
  });

  const currentTier = tierIndex(tier);
  let nextTier = currentTier;
  let outcome: LeagueOutcome;
  let rewardCoins: number;

  if (previousWeekXp <= 0) {
    outcome = 'unranked';
    rewardCoins = 0;
  } else if (table.userRank <= PROMOTION_SPOTS) {
    if (currentTier < LEAGUE_TIERS.length - 1) {
      nextTier = currentTier + 1;
      outcome = 'promoted';
    } else {
      outcome = 'held';
    }
    rewardCoins = table.userRank === 1 ? 150 : table.userRank === 2 ? 120 : 100;
  } else if (table.userRank > table.total - DEMOTION_SPOTS) {
    if (currentTier > 0) {
      nextTier = currentTier - 1;
      outcome = 'demoted';
    } else {
      outcome = 'held';
    }
    rewardCoins = 20;
  } else {
    outcome = 'held';
    rewardCoins = 50;
  }

  const lastResult: LeagueLastResult = {
    weekStart: previousWeekStart,
    tier: currentTier,
    rank: table.userRank,
    total: table.total,
    weeklyXp: Math.round(previousWeekXp),
    outcome,
    rewardCoins,
  };

  return {
    tier: nextTier,
    weekStart: currentWeekStart,
    lastResult,
    rewardCoins,
    promoted: outcome === 'promoted',
    demoted: outcome === 'demoted',
  };
}

/** Sums XP from an XP log (dateKey → xp) for the 7 days starting at weekStart. */
export function weeklyXpFromLog(xpLog: Record<string, number>, weekStart: string): number {
  let total = 0;
  for (let i = 0; i < 7; i += 1) {
    total += xpLog[addDaysKey(weekStart, i)] ?? 0;
  }
  return total;
}
