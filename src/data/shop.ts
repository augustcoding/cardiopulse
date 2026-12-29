import type { Ionicons } from '@expo/vector-icons';

export interface CosmeticItem {
  id: string;
  name: string;
  description: string;
  price: number;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  soft: string;
}

/** Cosmetic profile badges sold in the Coin Shop (purely visual, no gameplay effect). */
export const COSMETIC_ITEMS: readonly CosmeticItem[] = [
  {
    id: 'badge-cardio',
    name: 'Cardiology Ace',
    description: 'For those who read the ECG before the monitor does.',
    price: 220,
    icon: 'heart',
    color: '#E11D48',
    soft: '#E11D4822',
  },
  {
    id: 'badge-nights',
    name: 'Night Shift Hero',
    description: 'Keeps the ward safe after dark.',
    price: 180,
    icon: 'moon',
    color: '#6366F1',
    soft: '#6366F122',
  },
  {
    id: 'badge-pulse',
    name: 'Pulse Responder',
    description: 'First to the arrest call, every time.',
    price: 260,
    icon: 'pulse',
    color: '#0D9488',
    soft: '#0D948822',
  },
  {
    id: 'badge-scholar',
    name: 'Clinical Scholar',
    description: 'Evidence at the bedside, every decision.',
    price: 320,
    icon: 'school',
    color: '#7C3AED',
    soft: '#7C3AED22',
  },
  {
    id: 'badge-gold',
    name: 'Gold Stethoscope',
    description: 'The signature of a rising specialist.',
    price: 500,
    icon: 'medal',
    color: '#CA8A04',
    soft: '#CA8A0422',
  },
  {
    id: 'badge-legend',
    name: 'Ward Legend',
    description: 'Top of the league, top of your game.',
    price: 750,
    icon: 'sparkles',
    color: '#B45309',
    soft: '#B4530922',
  },
];

export const COSMETIC_MAP: Readonly<Record<string, CosmeticItem>> = Object.fromEntries(COSMETIC_ITEMS.map((c) => [c.id, c]));
