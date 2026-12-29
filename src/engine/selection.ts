import type { ClinicalCase } from '@/types/case';
import type { CaseRecord } from '@/types/progress';
import { MASTERY_THRESHOLD } from './scoring';

/**
 * Picks a case for Clinical Mode / Quick Practice / "Another Case":
 *  1. Never a follow-up (those are reached from their parent's summary).
 *  2. Never the case just played (when another case exists).
 *  3. Prefer cases never attempted → then cases not yet mastered → then any.
 * Selection within each pool is random.
 */
export function pickClinicalCase(
  allCases: readonly ClinicalCase[],
  caseResults: Readonly<Record<string, CaseRecord>>,
  lastCaseId: string | null = null,
  rng: () => number = Math.random,
): ClinicalCase | null {
  const roots = allCases.filter((c) => c.isFollowUp !== true);
  if (roots.length === 0) return null;

  const withoutLast = roots.filter((c) => c.id !== lastCaseId);
  const pool = withoutLast.length > 0 ? withoutLast : roots;

  const pick = (items: readonly ClinicalCase[]): ClinicalCase | null => {
    if (items.length === 0) return null;
    const index = Math.min(items.length - 1, Math.max(0, Math.floor(rng() * items.length)));
    return items[index] ?? null;
  };

  const unattempted = pool.filter((c) => (caseResults[c.id]?.attempts ?? 0) === 0);
  const fromUnattempted = pick(unattempted);
  if (fromUnattempted) return fromUnattempted;

  const unmastered = pool.filter((c) => (caseResults[c.id]?.bestScore ?? 0) < MASTERY_THRESHOLD);
  const fromUnmastered = pick(unmastered);
  if (fromUnmastered) return fromUnmastered;

  return pick(pool);
}

/**
 * Returns the next unmastered case of a playlist (module), or the first case
 * when everything is mastered. Returns null for an empty playlist.
 */
export function pickNextInModule(
  caseIds: readonly string[],
  byId: ReadonlyMap<string, ClinicalCase>,
  caseResults: Readonly<Record<string, CaseRecord>>,
): ClinicalCase | null {
  const cases = caseIds.map((id) => byId.get(id)).filter((c): c is ClinicalCase => c !== undefined);
  if (cases.length === 0) return null;
  const nextUnmastered = cases.find((c) => (caseResults[c.id]?.bestScore ?? 0) < MASTERY_THRESHOLD);
  return nextUnmastered ?? cases[0] ?? null;
}
