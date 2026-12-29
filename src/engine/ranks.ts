export interface RankTier {
  id: string;
  name: string;
  minXp: number;
  minTrophies: number;
  blurb: string;
  /** Ionicons glyph name. */
  icon: string;
}

/**
 * Medical rank ladder. Each rank needs both XP and a minimum number of trophies,
 * so progression reflects sustained learning and breadth, not just grinding.
 */
export const RANKS: readonly RankTier[] = [
  {
    id: 'intern',
    name: 'Intern',
    minXp: 0,
    minTrophies: 0,
    blurb: 'Finding your feet on the wards — every case builds your clinical pattern recognition.',
    icon: 'medkit-outline',
  },
  {
    id: 'junior-resident',
    name: 'Junior Resident',
    minXp: 200,
    minTrophies: 1,
    blurb: 'You are structuring a focused workup and recognising common emergencies.',
    icon: 'clipboard-outline',
  },
  {
    id: 'senior-resident',
    name: 'Senior Resident',
    minXp: 600,
    minTrophies: 3,
    blurb: 'Your plans are safe and stewarded — you order what the patient needs and no more.',
    icon: 'pulse-outline',
  },
  {
    id: 'registrar',
    name: 'Registrar',
    minXp: 1200,
    minTrophies: 6,
    blurb: 'You anticipate complications, spot red flags early and manage the undifferentiated patient.',
    icon: 'school-outline',
  },
  {
    id: 'specialist',
    name: 'Specialist',
    minXp: 2200,
    minTrophies: 9,
    blurb: 'Consistently high scores across specialties with near-flawless diagnostic stewardship.',
    icon: 'ribbon-outline',
  },
  {
    id: 'super-specialist',
    name: 'Super Specialist',
    minXp: 3500,
    minTrophies: 12,
    blurb: 'Mastery across the case bank — a role model for safe, evidence-based clinical reasoning.',
    icon: 'trophy-outline',
  },
];

export interface RankPosition {
  current: RankTier;
  index: number;
}

/** Highest rank whose XP and trophy requirements are both satisfied. */
export function rankFor(xp: number, trophyCount: number): RankPosition {
  let index = 0;
  for (let i = 0; i < RANKS.length; i += 1) {
    const tier = RANKS[i];
    if (tier && xp >= tier.minXp && trophyCount >= tier.minTrophies) {
      index = i;
    }
  }
  const current = RANKS[index] ?? RANKS[0]!;
  return { current, index };
}

export interface RankProgress extends RankPosition {
  next: RankTier | null;
  xpIntoRank: number;
  xpForNext: number;
  xpToNext: number;
  trophiesToNext: number;
  /** 0..1 progress on XP requirement for the next rank. */
  xpProgress: number;
  /** 0..1 progress on trophy requirement for the next rank. */
  trophyProgress: number;
  /** 0..1 overall progress toward the next rank (the slower of the two requirements). */
  progress: number;
}

export function getRankProgress(xp: number, trophyCount: number): RankProgress {
  const { current, index } = rankFor(xp, trophyCount);
  const next = RANKS[index + 1] ?? null;

  if (!next) {
    return {
      current,
      index,
      next: null,
      xpIntoRank: xp - current.minXp,
      xpForNext: 0,
      xpToNext: 0,
      trophiesToNext: 0,
      xpProgress: 1,
      trophyProgress: 1,
      progress: 1,
    };
  }

  const xpForNext = next.minXp - current.minXp;
  const xpIntoRank = Math.max(0, xp - current.minXp);
  const xpProgress = xpForNext <= 0 ? 1 : Math.min(1, xpIntoRank / xpForNext);

  const trophiesForNext = next.minTrophies - current.minTrophies;
  const trophiesIntoRank = Math.max(0, trophyCount - current.minTrophies);
  const trophyProgress = trophiesForNext <= 0 ? 1 : Math.min(1, trophiesIntoRank / trophiesForNext);

  return {
    current,
    index,
    next,
    xpIntoRank,
    xpForNext,
    xpToNext: Math.max(0, next.minXp - xp),
    trophiesToNext: Math.max(0, next.minTrophies - trophyCount),
    xpProgress,
    trophyProgress,
    progress: Math.min(xpProgress, trophyProgress),
  };
}
