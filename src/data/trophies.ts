import type { Ionicons } from '@expo/vector-icons';

export type TrophyTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface TrophyDef {
  id: string;
  name: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  tier: TrophyTier;
}

export const TROPHY_TIER_COLORS: Record<TrophyTier, { color: string; soft: string }> = {
  bronze: { color: '#B45309', soft: '#B4530922' },
  silver: { color: '#64748B', soft: '#64748B22' },
  gold: { color: '#CA8A04', soft: '#CA8A0422' },
  platinum: { color: '#0E7490', soft: '#0E749022' },
};

export const TROPHIES: readonly TrophyDef[] = [
  {
    id: 'first_case',
    name: 'First Case',
    description: 'Complete your first clinical case.',
    icon: 'medkit-outline',
    tier: 'bronze',
  },
  {
    id: 'case_explorer',
    name: 'Case Explorer',
    description: 'Complete 5 different cases.',
    icon: 'compass-outline',
    tier: 'bronze',
  },
  {
    id: 'case_scholar',
    name: 'Case Scholar',
    description: 'Complete 10 different cases.',
    icon: 'library-outline',
    tier: 'silver',
  },
  {
    id: 'case_bank_master',
    name: 'Case Bank Master',
    description: 'Complete every case in the CardioPulse seed bank.',
    icon: 'school-outline',
    tier: 'platinum',
  },
  {
    id: 'streak_3',
    name: 'On a Roll',
    description: 'Reach a 3-day learning streak.',
    icon: 'flame-outline',
    tier: 'bronze',
  },
  {
    id: 'streak_7',
    name: 'Week Warrior',
    description: 'Reach a 7-day learning streak.',
    icon: 'flame',
    tier: 'silver',
  },
  {
    id: 'streak_30',
    name: 'Unstoppable',
    description: 'Reach a 30-day learning streak.',
    icon: 'bonfire-outline',
    tier: 'gold',
  },
  {
    id: 'zero_over_testing',
    name: 'Steward of Diagnostics',
    description: 'Order every essential test with zero unnecessary or harmful tests.',
    icon: 'shield-checkmark-outline',
    tier: 'silver',
  },
  {
    id: 'flawless',
    name: 'Perfect Score',
    description: 'Score 100/100 on any case.',
    icon: 'star',
    tier: 'gold',
  },
  {
    id: 'specialty_master',
    name: 'Specialty Master',
    description: 'Master every seed case in at least one specialty (70+ on each).',
    icon: 'ribbon-outline',
    tier: 'gold',
  },
  {
    id: 'follow_up_finisher',
    name: 'Follow-Up Finisher',
    description: 'Complete a "Patient Returns" follow-up visit.',
    icon: 'arrow-redo-outline',
    tier: 'bronze',
  },
  {
    id: 'attending_mind',
    name: 'Attending Mind',
    description: 'Score 85 or higher on an Attending-level case.',
    icon: 'briefcase-outline',
    tier: 'gold',
  },
  {
    id: 'growth_mindset',
    name: 'Growth Mindset',
    description: 'Improve a previous best score on a case by 20 points or more.',
    icon: 'trending-up-outline',
    tier: 'bronze',
  },
  {
    id: 'cards_25',
    name: 'Card Sharp',
    description: 'Review 25 flashcards.',
    icon: 'albums-outline',
    tier: 'bronze',
  },
  {
    id: 'cards_100',
    name: 'Memory Master',
    description: 'Review 100 flashcards.',
    icon: 'layers-outline',
    tier: 'gold',
  },
  {
    id: 'mcq_ace',
    name: 'MCQ Ace',
    description: 'Answer 20 MCQs correctly.',
    icon: 'help-circle-outline',
    tier: 'silver',
  },
  {
    id: 'module_builder',
    name: 'Curriculum Designer',
    description: 'Create your own custom study module.',
    icon: 'construct-outline',
    tier: 'bronze',
  },
  {
    id: 'first_purchase',
    name: 'Smart Shopper',
    description: 'Buy your first item from the Coin Shop.',
    icon: 'bag-handle-outline',
    tier: 'bronze',
  },
  {
    id: 'league_promoted',
    name: 'League Climber',
    description: 'Get promoted in the weekly league.',
    icon: 'podium-outline',
    tier: 'silver',
  },
  {
    id: 'pearl_collector',
    name: 'Pearl Collector',
    description: 'Bookmark 5 key learning points or pitfalls.',
    icon: 'bookmark-outline',
    tier: 'bronze',
  },
];

export const TROPHY_MAP: Readonly<Record<string, TrophyDef>> = Object.fromEntries(TROPHIES.map((t) => [t.id, t]));
