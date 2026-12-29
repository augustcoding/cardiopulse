import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Difficulty, Specialty } from '@/types/case';

export interface SpecialtyMeta {
  id: Specialty;
  tagline: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  /** Accent colour (readable on light and dark surfaces). */
  color: string;
  /** Translucent tint with the same hue (hex + alpha), works on light and dark. */
  soft: string;
}

export const SPECIALTY_META: Record<Specialty, SpecialtyMeta> = {
  Cardiology: {
    id: 'Cardiology',
    tagline: 'Chest pain, arrhythmia, heart failure',
    icon: 'heart-pulse',
    color: '#E11D48',
    soft: '#E11D4822',
  },
  Pulmonology: {
    id: 'Pulmonology',
    tagline: 'Breathlessness, airways, infections',
    icon: 'lungs',
    color: '#0284C7',
    soft: '#0284C722',
  },
  Endocrinology: {
    id: 'Endocrinology',
    tagline: 'Glucose, hormones, metabolic crises',
    icon: 'diabetes',
    color: '#7C3AED',
    soft: '#7C3AED22',
  },
  Gastroenterology: {
    id: 'Gastroenterology',
    tagline: 'GI bleeding, liver disease, abdomen',
    icon: 'stomach',
    color: '#D97706',
    soft: '#D9770622',
  },
  'Infectious Disease': {
    id: 'Infectious Disease',
    tagline: 'Fever, sepsis, tropical infections',
    icon: 'virus',
    color: '#0D9488',
    soft: '#0D948822',
  },
  Neurology: {
    id: 'Neurology',
    tagline: 'Headache, meningitis, focal deficits',
    icon: 'brain',
    color: '#4F46E5',
    soft: '#4F46E522',
  },
  Emergency: {
    id: 'Emergency',
    tagline: 'Time-critical resuscitation and toxidromes',
    icon: 'ambulance',
    color: '#DC2626',
    soft: '#DC262622',
  },
  Surgery: {
    id: 'Surgery',
    tagline: 'Acute abdomen, peri-operative care',
    icon: 'medical-bag',
    color: '#0369A1',
    soft: '#0369A122',
  },
};

export interface DifficultyMeta {
  id: Difficulty;
  blurb: string;
  icon: 'leaf-outline' | 'trending-up-outline' | 'flame-outline' | 'ribbon-outline';
  color: string;
  soft: string;
}

export const DIFFICULTY_META: Record<Difficulty, DifficultyMeta> = {
  Intern: {
    id: 'Intern',
    blurb: 'Classic presentations, core first steps',
    icon: 'leaf-outline',
    color: '#15803D',
    soft: '#15803D22',
  },
  Resident: {
    id: 'Resident',
    blurb: 'Sicker patients, competing priorities',
    icon: 'trending-up-outline',
    color: '#4338CA',
    soft: '#4338CA22',
  },
  Attending: {
    id: 'Attending',
    blurb: 'Complex, nuanced or rare presentations',
    icon: 'ribbon-outline',
    color: '#B45309',
    soft: '#B4530922',
  },
};
