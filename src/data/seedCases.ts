import type { ClinicalCase, Specialty } from '@/types/case';
import { adhfCase } from './cases/adhf';
import { appendicitisCase } from './cases/appendicitis';
import { meningitisCase } from './cases/bacterial-meningitis';
import { capCase } from './cases/cap';
import { dengueCase } from './cases/dengue';
import { dkaCase } from './cases/dka';
import { statusAsthmaticusCase } from './cases/status-asthmaticus';
import { stemiCase } from './cases/stemi';
import { thyroidStormCase } from './cases/thyroid-storm';
import { ugiBleedCase } from './cases/ugi-bleed';

/**
 * CardioPulse seed case bank — 10 original, medically accurate clinical cases
 * covering all 8 specialties. Each case lives in its own module under `cases/`
 * so content can be edited and reviewed independently; this file is the single
 * entry point the rest of the app imports.
 */
export const SEED_CASES: ClinicalCase[] = [
  stemiCase,
  dkaCase,
  dengueCase,
  capCase,
  appendicitisCase,
  adhfCase,
  ugiBleedCase,
  statusAsthmaticusCase,
  meningitisCase,
  thyroidStormCase,
];

/** Flattens root cases and their nested follow-up visits into a single list. */
export function flattenCases(roots: ClinicalCase[]): ClinicalCase[] {
  const out: ClinicalCase[] = [];
  for (const root of roots) {
    out.push(root);
    if (root.followUp) {
      out.push(root.followUp);
    }
  }
  return out;
}

/** Every seed case, including playable follow-up visits. */
export const SEED_ALL_CASES: ClinicalCase[] = flattenCases(SEED_CASES);

export const SEED_CASE_MAP: Readonly<Record<string, ClinicalCase>> = Object.fromEntries(
  SEED_ALL_CASES.map((c) => [c.id, c]),
);

/** Root cases (not follow-ups) grouped by specialty. */
export function seedRootCasesBySpecialty(specialty: Specialty): ClinicalCase[] {
  return SEED_CASES.filter((c) => c.specialty === specialty);
}
