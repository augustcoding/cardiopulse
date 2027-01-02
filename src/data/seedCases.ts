import type { ClinicalCase, Specialty } from '@/types/case';
import { acutePancreatitisCase } from './cases/acute-pancreatitis';
import { adhfCase } from './cases/adhf';
import { adrenalCrisisCase } from './cases/adrenal-crisis';
import { anaphylaxisShockCase } from './cases/anaphylaxis-shock';
import { aorticDissectionCase } from './cases/aortic-dissection';
import { appendicitisCase } from './cases/appendicitis';
import { ascendingCholangitisCase } from './cases/ascending-cholangitis';
import { meningitisCase } from './cases/bacterial-meningitis';
import { capCase } from './cases/cap';
import { dengueCase } from './cases/dengue';
import { dkaCase } from './cases/dka';
import { ischemicStrokeCase } from './cases/ischemic-stroke';
import { necrotisingFasciitisCase } from './cases/necrotising-fasciitis';
import { peMassiveCase } from './cases/pe-massive';
import { statusAsthmaticusCase } from './cases/status-asthmaticus';
import { statusEpilepticusCase } from './cases/status-epilepticus';
import { stemiCase } from './cases/stemi';
import { thyroidStormCase } from './cases/thyroid-storm';
import { ugiBleedCase } from './cases/ugi-bleed';
import { urosepsisShockCase } from './cases/urosepsis-shock';
import { attachSeedImages } from './seedImages';

/**
 * CardioPulse seed case bank — 20 original, peer-reviewed clinical cases
 * covering all 8 specialties and all 3 difficulty tiers (Intern, Resident,
 * Attending), plus 5 playable follow-up visits (25 cases total).
 * Each case lives in its own module under `cases/` so content can be edited
 * and reviewed independently; this file is the single entry point the rest of
 * the app imports.
 */
export const SEED_CASES: ClinicalCase[] = [
  // Cardiology (3)
  stemiCase,
  adhfCase,
  aorticDissectionCase,
  // Pulmonology (3)
  capCase,
  statusAsthmaticusCase,
  peMassiveCase,
  // Endocrinology (2)
  dkaCase,
  adrenalCrisisCase,
  // Gastroenterology (3)
  ugiBleedCase,
  acutePancreatitisCase,
  ascendingCholangitisCase,
  // Infectious Disease (2)
  dengueCase,
  urosepsisShockCase,
  // Neurology (3)
  meningitisCase,
  ischemicStrokeCase,
  statusEpilepticusCase,
  // Emergency (2)
  thyroidStormCase,
  anaphylaxisShockCase,
  // Surgery (2)
  appendicitisCase,
  necrotisingFasciitisCase,
].map(attachSeedImages);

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
