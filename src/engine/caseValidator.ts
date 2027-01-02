import {
  CASE_SETTINGS,
  DIFFICULTIES,
  IMAGE_MODALITIES,
  SPECIALTIES,
  TEST_CATEGORIES,
  VALUE_TIERS,
  type CaseSetting,
  type ChartNotes,
  type ClinicalCase,
  type ComorbidityOption,
  type DiagnosisOption,
  type Difficulty,
  type ExamFinding,
  type Flashcard,
  type ImageModality,
  type Investigation,
  type InvestigationImage,
  type ManagementOption,
  type Mcq,
  type PatientBrief,
  type Specialty,
  type TestCategory,
  type ValueTier,
  type Vital,
  type VitalStatus,
} from '@/types/case';

/**
 * Runtime validation for the Case Bank Manager (JSON import).
 * Zero dependencies: walks an `unknown` value and collects path-prefixed errors
 * so the UI can show exactly what is wrong, e.g.
 *   cases[0].investigations[2].value: must be one of essential | helpful | unnecessary | harmful
 */

export interface ValidationSuccess {
  ok: true;
  cases: ClinicalCase[];
  warnings: string[];
}

export interface ValidationFailure {
  ok: false;
  errors: string[];
  warnings: string[];
}

export type ValidationResult = ValidationSuccess | ValidationFailure;

export const VALIDATION_LIMITS = {
  maxCasesPerImport: 50,
  investigations: { min: 5, max: 14 },
  differentials: { min: 3, max: 10 },
  comorbidities: { min: 0, max: 8 },
  management: { min: 3, max: 14 },
  keyPoints: { min: 1, max: 12 },
  pitfalls: { min: 1, max: 12 },
  flashcards: { min: 1, max: 8 },
  mcqs: { min: 1, max: 6 },
  mcqOptions: { min: 2, max: 6 },
  vitals: { min: 3, max: 10 },
  examFindings: { min: 2, max: 14 },
  idPattern: /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i,
} as const;

const SEXES = ['Male', 'Female'] as const;
const VITAL_STATUSES: readonly VitalStatus[] = ['normal', 'abnormal', 'critical'];

type Rec = Record<string, unknown>;

function isRecord(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function typeName(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

class Ctx {
  errors: string[] = [];
  warnings: string[] = [];

  err(path: string, message: string): void {
    if (this.errors.length < 60) this.errors.push(`${path}: ${message}`);
  }

  warn(message: string): void {
    if (this.warnings.length < 30) this.warnings.push(message);
  }

  record(v: unknown, path: string): Rec | null {
    if (!isRecord(v)) {
      this.err(path, `expected an object, got ${typeName(v)}`);
      return null;
    }
    return v;
  }

  string(o: Rec, key: string, path: string, opts: { min?: number; max?: number; optional?: boolean; fallback?: string } = {}): string {
    const raw = o[key];
    const p = `${path}.${key}`;
    if (raw === undefined || raw === null) {
      if (opts.optional) return opts.fallback ?? '';
      this.err(p, 'is required (string)');
      return '';
    }
    if (typeof raw !== 'string') {
      this.err(p, `expected a string, got ${typeName(raw)}`);
      return '';
    }
    const s = raw.trim();
    const min = opts.min ?? 1;
    if (s.length < min) {
      if (opts.optional && s.length === 0) return opts.fallback ?? '';
      this.err(p, min === 1 ? 'must not be empty' : `must be at least ${min} characters`);
      return '';
    }
    if (opts.max !== undefined && s.length > opts.max) {
      this.err(p, `must be at most ${opts.max} characters`);
      return s.slice(0, opts.max);
    }
    return s;
  }

  optString(o: Rec, key: string, path: string, max = 400): string | undefined {
    const raw = o[key];
    if (raw === undefined || raw === null) return undefined;
    if (typeof raw !== 'string') {
      this.err(`${path}.${key}`, `expected a string, got ${typeName(raw)}`);
      return undefined;
    }
    const s = raw.trim();
    if (s.length === 0) return undefined;
    if (s.length > max) {
      this.err(`${path}.${key}`, `must be at most ${max} characters`);
      return s.slice(0, max);
    }
    return s;
  }

  enumValue<T extends string>(o: Rec, key: string, path: string, allowed: readonly T[]): T {
    const raw = o[key];
    if (typeof raw === 'string') {
      const hit = allowed.find((a) => a.toLowerCase() === raw.trim().toLowerCase());
      if (hit) return hit;
    }
    this.err(`${path}.${key}`, `must be one of ${allowed.join(' | ')}${raw === undefined ? ' (missing)' : ` (got ${JSON.stringify(raw)})`}`);
    return allowed[0]!;
  }

  boolean(o: Rec, key: string, path: string, fallback = false): boolean {
    const raw = o[key];
    if (typeof raw === 'boolean') return raw;
    if (raw === undefined) {
      this.err(`${path}.${key}`, 'is required (true or false)');
      return fallback;
    }
    this.err(`${path}.${key}`, `expected true or false, got ${typeName(raw)}`);
    return fallback;
  }

  number(o: Rec, key: string, path: string, opts: { min: number; max: number; integer?: boolean; optional?: boolean; fallback?: number }): number {
    const raw = o[key];
    if ((raw === undefined || raw === null) && opts.optional) return opts.fallback ?? opts.min;
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      this.err(`${path}.${key}`, raw === undefined ? 'is required (number)' : `expected a number, got ${typeName(raw)}`);
      return opts.fallback ?? opts.min;
    }
    const value = opts.integer === false ? raw : Math.round(raw);
    if (opts.integer !== false && Math.abs(raw - value) > 1e-9) {
      this.err(`${path}.${key}`, 'must be a whole number');
    }
    if (value < opts.min || value > opts.max) {
      this.err(`${path}.${key}`, `must be between ${opts.min} and ${opts.max} (got ${raw})`);
      return Math.min(opts.max, Math.max(opts.min, value));
    }
    return value;
  }

  array(o: Rec, key: string, path: string, opts: { min: number; max: number }): unknown[] {
    const raw = o[key];
    const p = `${path}.${key}`;
    if (raw === undefined || raw === null) {
      this.err(p, 'is required (array)');
      return [];
    }
    if (!Array.isArray(raw)) {
      this.err(p, `expected an array, got ${typeName(raw)}`);
      return [];
    }
    if (raw.length < opts.min) this.err(p, `must contain at least ${opts.min} item${opts.min === 1 ? '' : 's'} (got ${raw.length})`);
    if (raw.length > opts.max) this.err(p, `must contain at most ${opts.max} items (got ${raw.length})`);
    return raw;
  }

  stringArray(o: Rec, key: string, path: string, opts: { min: number; max: number; itemMax?: number; optional?: boolean }): string[] {
    const raw = o[key];
    const p = `${path}.${key}`;
    if ((raw === undefined || raw === null) && opts.optional) return [];
    if (!Array.isArray(raw)) {
      if (raw === undefined || raw === null) this.err(p, 'is required (array of strings)');
      else this.err(p, `expected an array of strings, got ${typeName(raw)}`);
      return [];
    }
    if (raw.length < opts.min) this.err(p, `must contain at least ${opts.min} item${opts.min === 1 ? '' : 's'}`);
    if (raw.length > opts.max) this.err(p, `must contain at most ${opts.max} items`);
    const out: string[] = [];
    const itemMax = opts.itemMax ?? 400;
    raw.forEach((item, i) => {
      if (typeof item !== 'string') {
        this.err(`${p}[${i}]`, `expected a string, got ${typeName(item)}`);
        return;
      }
      const s = item.trim();
      if (s.length === 0) {
        this.err(`${p}[${i}]`, 'must not be empty');
        return;
      }
      if (s.length > itemMax) {
        this.err(`${p}[${i}]`, `must be at most ${itemMax} characters`);
        return;
      }
      out.push(s);
    });
    return out;
  }
}

function validateBrief(raw: unknown, path: string, ctx: Ctx): PatientBrief {
  const o = ctx.record(raw, path) ?? {};

  const vitalsRaw = ctx.array(o, 'vitals', path, VALIDATION_LIMITS.vitals);
  const vitals: Vital[] = [];
  vitalsRaw.forEach((v, i) => {
    const vp = `${path}.vitals[${i}]`;
    const vo = ctx.record(v, vp);
    if (!vo) return;
    const unit = ctx.optString(vo, 'unit', vp, 40);
    vitals.push({
      label: ctx.string(vo, 'label', vp, { max: 40 }),
      value: ctx.string(vo, 'value', vp, { max: 40 }),
      ...(unit !== undefined ? { unit } : {}),
      status: ctx.enumValue(vo, 'status', vp, VITAL_STATUSES),
    });
  });

  const findingsRaw = ctx.array(o, 'examFindings', path, VALIDATION_LIMITS.examFindings);
  const examFindings: ExamFinding[] = [];
  findingsRaw.forEach((f, i) => {
    const fp = `${path}.examFindings[${i}]`;
    const fo = ctx.record(f, fp);
    if (!fo) return;
    examFindings.push({
      system: ctx.string(fo, 'system', fp, { max: 48 }),
      finding: ctx.string(fo, 'finding', fp, { max: 400 }),
      abnormal: ctx.boolean(fo, 'abnormal', fp),
    });
  });

  const notesPath = `${path}.chartNotes`;
  const notesRaw = ctx.record(o.chartNotes, notesPath) ?? {};
  const chartNotes: ChartNotes = {
    allergies: ctx.stringArray(notesRaw, 'allergies', notesPath, { min: 0, max: 12, itemMax: 120 }),
    medications: ctx.stringArray(notesRaw, 'medications', notesPath, { min: 0, max: 20, itemMax: 160 }),
    pastHistory: ctx.stringArray(notesRaw, 'pastHistory', notesPath, { min: 0, max: 20, itemMax: 200 }),
    socialHistory: ctx.string(notesRaw, 'socialHistory', notesPath, { optional: true, fallback: '', max: 400 }),
  };

  return {
    age: ctx.number(o, 'age', path, { min: 0, max: 120 }),
    sex: ctx.enumValue(o, 'sex', path, SEXES),
    setting: ctx.enumValue(o, 'setting', path, CASE_SETTINGS) as CaseSetting,
    chiefComplaint: ctx.string(o, 'chiefComplaint', path, { max: 300 }),
    hpi: ctx.string(o, 'hpi', path, { min: 20, max: 2000 }),
    vitals,
    examFindings,
    mentorInsight: ctx.string(o, 'mentorInsight', path, { min: 10, max: 800 }),
    chartNotes,
  };
}

function validateCaseContent(
  raw: unknown,
  path: string,
  ctx: Ctx,
): {
  brief: PatientBrief;
  investigations: Investigation[];
  differentials: DiagnosisOption[];
  correctDiagnosisId: string;
  comorbidities: ComorbidityOption[];
  management: ManagementOption[];
  explanation: string;
  keyPoints: string[];
  pitfalls: string[];
  flashcards: Flashcard[];
  mcqs: Mcq[];
} {
  const o = ctx.record(raw, path) ?? {};
  const brief = validateBrief(o.brief, `${path}.brief`, ctx);

  // ---------------------------------------------------------------- investigations
  const invRaw = ctx.array(o, 'investigations', path, VALIDATION_LIMITS.investigations);
  const investigations: Investigation[] = [];
  const invIds = new Set<string>();
  invRaw.forEach((item, i) => {
    const ip = `${path}.investigations[${i}]`;
    const io = ctx.record(item, ip);
    if (!io) return;
    const id = ctx.string(io, 'id', ip, { max: 64 });
    if (id && !VALIDATION_LIMITS.idPattern.test(id)) ctx.err(`${ip}.id`, 'use letters, digits, hyphens or underscores only');
    if (id && invIds.has(id)) ctx.err(`${ip}.id`, `duplicate investigation id "${id}"`);
    invIds.add(id);

    let image: InvestigationImage | undefined;
    if (io.image !== undefined && io.image !== null) {
      const imp = `${ip}.image`;
      const imo = ctx.record(io.image, imp);
      if (imo) {
        const assetKey = ctx.optString(imo, 'assetKey', imp, 80);
        if (assetKey && !VALIDATION_LIMITS.idPattern.test(assetKey)) {
          ctx.err(`${imp}.assetKey`, 'use letters, digits, hyphens or underscores only');
        }
        const url = ctx.optString(imo, 'url', imp, 600);
        if (url && !/^https?:\/\//i.test(url)) {
          ctx.err(`${imp}.url`, 'must start with https:// or http://');
        }
        if (!assetKey && !url) {
          ctx.err(imp, 'must specify either "assetKey" (bundled asset) or "url" (https://...)');
        }
        const modality = ctx.enumValue(imo, 'modality', imp, IMAGE_MODALITIES) as ImageModality;
        const view = ctx.optString(imo, 'view', imp, 80);
        const attribution = ctx.string(imo, 'attribution', imp, {
          optional: true,
          fallback: 'Open-license clinical reference',
          max: 240,
        });
        const sourceUrl = ctx.optString(imo, 'sourceUrl', imp, 600);
        if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) {
          ctx.err(`${imp}.sourceUrl`, 'must start with https:// or http://');
        }
        let hideReportInitially: boolean | undefined;
        if (imo.hideReportInitially !== undefined && imo.hideReportInitially !== null) {
          hideReportInitially = ctx.boolean(imo, 'hideReportInitially', imp, true);
        }
        image = {
          ...(assetKey ? { assetKey } : {}),
          ...(url ? { url } : {}),
          modality,
          ...(view !== undefined ? { view } : {}),
          attribution,
          ...(sourceUrl !== undefined ? { sourceUrl } : {}),
          ...(hideReportInitially !== undefined ? { hideReportInitially } : {}),
        };
      }
    }

    investigations.push({
      id,
      name: ctx.string(io, 'name', ip, { max: 120 }),
      category: ctx.enumValue(io, 'category', ip, TEST_CATEGORIES) as TestCategory,
      value: ctx.enumValue(io, 'value', ip, VALUE_TIERS) as ValueTier,
      result: ctx.string(io, 'result', ip, { max: 600 }),
      rationale: ctx.string(io, 'rationale', ip, { min: 10, max: 600 }),
      ...(image ? { image } : {}),
    });
  });
  if (invRaw.length >= VALIDATION_LIMITS.investigations.min) {
    if (!investigations.some((t) => t.value === 'essential')) ctx.err(`${path}.investigations`, 'must include at least one "essential" investigation');
    if (!investigations.some((t) => t.value !== 'essential')) ctx.warn(`${path}: all investigations are "essential" — add helpful/unnecessary/harmful options for a meaningful stewardship score.`);
  }

  // ---------------------------------------------------------------- differentials & comorbidities
  const diffRaw = ctx.array(o, 'differentials', path, VALIDATION_LIMITS.differentials);
  const differentials: DiagnosisOption[] = [];
  const diffIds = new Set<string>();
  diffRaw.forEach((item, i) => {
    const dp = `${path}.differentials[${i}]`;
    const dobj = ctx.record(item, dp);
    if (!dobj) return;
    const id = ctx.string(dobj, 'id', dp, { max: 64 });
    if (id && diffIds.has(id)) ctx.err(`${dp}.id`, `duplicate differential id "${id}"`);
    diffIds.add(id);
    const sublabel = ctx.optString(dobj, 'sublabel', dp, 160);
    differentials.push({ id, label: ctx.string(dobj, 'label', dp, { max: 140 }), ...(sublabel !== undefined ? { sublabel } : {}) });
  });

  const correctDiagnosisId = ctx.string(o, 'correctDiagnosisId', path, { max: 64 });
  if (correctDiagnosisId && diffIds.size > 0 && !diffIds.has(correctDiagnosisId)) {
    ctx.err(`${path}.correctDiagnosisId`, `"${correctDiagnosisId}" does not match any differential id`);
  }

  const comRaw = ctx.array(o, 'comorbidities', path, VALIDATION_LIMITS.comorbidities);
  const comorbidities: ComorbidityOption[] = [];
  const comIds = new Set<string>();
  comRaw.forEach((item, i) => {
    const cp = `${path}.comorbidities[${i}]`;
    const cobj = ctx.record(item, cp);
    if (!cobj) return;
    const id = ctx.string(cobj, 'id', cp, { max: 64 });
    if (id && comIds.has(id)) ctx.err(`${cp}.id`, `duplicate comorbidity id "${id}"`);
    comIds.add(id);
    const detail = ctx.optString(cobj, 'detail', cp, 160);
    comorbidities.push({
      id,
      label: ctx.string(cobj, 'label', cp, { max: 140 }),
      ...(detail !== undefined ? { detail } : {}),
      correct: ctx.boolean(cobj, 'correct', cp),
      rationale: ctx.string(cobj, 'rationale', cp, { min: 10, max: 600 }),
    });
  });
  if (comorbidities.length > 0 && !comorbidities.some((c) => c.correct)) {
    ctx.err(`${path}.comorbidities`, 'when comorbidities are provided, at least one must have "correct": true (else use an empty array)');
  }

  // ---------------------------------------------------------------- management
  const mgmtRaw = ctx.array(o, 'management', path, VALIDATION_LIMITS.management);
  const management: ManagementOption[] = [];
  const mgmtIds = new Set<string>();
  mgmtRaw.forEach((item, i) => {
    const mp = `${path}.management[${i}]`;
    const mobj = ctx.record(item, mp);
    if (!mobj) return;
    const id = ctx.string(mobj, 'id', mp, { max: 64 });
    if (id && mgmtIds.has(id)) ctx.err(`${mp}.id`, `duplicate management id "${id}"`);
    mgmtIds.add(id);
    const detail = ctx.optString(mobj, 'detail', mp, 200);
    management.push({
      id,
      label: ctx.string(mobj, 'label', mp, { max: 220 }),
      ...(detail !== undefined ? { detail } : {}),
      value: ctx.enumValue(mobj, 'value', mp, VALUE_TIERS) as ValueTier,
      rationale: ctx.string(mobj, 'rationale', mp, { min: 10, max: 600 }),
    });
  });
  if (mgmtRaw.length >= VALIDATION_LIMITS.management.min) {
    if (!management.some((m) => m.value === 'essential')) ctx.err(`${path}.management`, 'must include at least one "essential" action');
    if (!management.some((m) => m.value === 'harmful')) ctx.warn(`${path}: no "harmful" management option — consider adding a contraindicated trap.`);
  }

  // ---------------------------------------------------------------- text & learning content
  const explanation = ctx.string(o, 'explanation', path, { min: 40, max: 3000 });
  const keyPoints = ctx.stringArray(o, 'keyPoints', path, { min: VALIDATION_LIMITS.keyPoints.min, max: VALIDATION_LIMITS.keyPoints.max, itemMax: 400 });
  const pitfalls = ctx.stringArray(o, 'pitfalls', path, { min: VALIDATION_LIMITS.pitfalls.min, max: VALIDATION_LIMITS.pitfalls.max, itemMax: 400 });

  const fcRaw = ctx.array(o, 'flashcards', path, VALIDATION_LIMITS.flashcards);
  const flashcards: Flashcard[] = [];
  const fcIds = new Set<string>();
  fcRaw.forEach((item, i) => {
    const fp = `${path}.flashcards[${i}]`;
    const fobj = ctx.record(item, fp);
    if (!fobj) return;
    const id = ctx.string(fobj, 'id', fp, { max: 64 });
    if (id && fcIds.has(id)) ctx.err(`${fp}.id`, `duplicate flashcard id "${id}"`);
    fcIds.add(id);
    flashcards.push({
      id,
      front: ctx.string(fobj, 'front', fp, { max: 500 }),
      back: ctx.string(fobj, 'back', fp, { min: 2, max: 800 }),
    });
  });

  const mcqRaw = ctx.array(o, 'mcqs', path, VALIDATION_LIMITS.mcqs);
  const mcqs: Mcq[] = [];
  const mcqIds = new Set<string>();
  mcqRaw.forEach((item, i) => {
    const mp = `${path}.mcqs[${i}]`;
    const mobj = ctx.record(item, mp);
    if (!mobj) return;
    const id = ctx.string(mobj, 'id', mp, { max: 64 });
    if (id && mcqIds.has(id)) ctx.err(`${mp}.id`, `duplicate MCQ id "${id}"`);
    mcqIds.add(id);

    const optsRaw = ctx.array(mobj, 'options', mp, VALIDATION_LIMITS.mcqOptions);
    const options: string[] = [];
    optsRaw.forEach((opt, oi) => {
      const op = `${mp}.options[${oi}]`;
      if (typeof opt !== 'string' || opt.trim().length === 0) {
        ctx.err(op, 'must be a non-empty string');
        options.push('');
      } else if (opt.trim().length > 300) {
        ctx.err(op, 'must be at most 300 characters');
        options.push(opt.trim().slice(0, 300));
      } else {
        options.push(opt.trim());
      }
    });

    const correctIndex = ctx.number(mobj, 'correctIndex', mp, { min: 0, max: 99 });
    if (optsRaw.length >= VALIDATION_LIMITS.mcqOptions.min && correctIndex > optsRaw.length - 1) {
      ctx.err(`${mp}.correctIndex`, `must be between 0 and ${optsRaw.length - 1} (got ${correctIndex})`);
    }
    if (new Set(options).size !== options.length) ctx.err(`${mp}.options`, 'options must be unique');

    mcqs.push({
      id,
      question: ctx.string(mobj, 'question', mp, { min: 5, max: 600 }),
      options,
      correctIndex: Math.min(Math.max(0, correctIndex), Math.max(0, options.length - 1)),
      rationale: ctx.string(mobj, 'rationale', mp, { min: 10, max: 900 }),
    });
  });

  return {
    brief,
    investigations,
    differentials,
    correctDiagnosisId,
    comorbidities,
    management,
    explanation,
    keyPoints,
    pitfalls,
    flashcards,
    mcqs,
  };
}

function defaultRewards(difficulty: Difficulty): { xp: number; coins: number } {
  if (difficulty === 'Attending') return { xp: 110, coins: 55 };
  if (difficulty === 'Resident') return { xp: 90, coins: 45 };
  return { xp: 70, coins: 35 };
}

function validateCaseObject(
  raw: unknown,
  path: string,
  ctx: Ctx,
  seenIds: Set<string>,
  parentId?: string,
): ClinicalCase | null {
  const o = ctx.record(raw, path);
  if (!o) return null;

  const id = ctx.string(o, 'id', path, { max: 64 });
  if (id) {
    if (!VALIDATION_LIMITS.idPattern.test(id)) {
      ctx.err(`${path}.id`, 'use letters, digits, hyphens or underscores only (e.g. "acute-gout-flare")');
    } else if (seenIds.has(id)) {
      ctx.err(`${path}.id`, `"${id}" already exists (case ids must be unique across the seed bank and your custom cases)`);
    } else {
      seenIds.add(id);
    }
  }

  const difficulty = ctx.enumValue(o, 'difficulty', path, DIFFICULTIES) as Difficulty;
  const defaults = defaultRewards(difficulty);
  const content = validateCaseContent(o, path, ctx);

  const followUpRaw = o.followUp;
  let followUp: ClinicalCase | undefined;
  if (followUpRaw !== undefined && followUpRaw !== null) {
    if (parentId !== undefined) {
      ctx.err(`${path}.followUp`, 'a follow-up visit cannot itself have another follow-up');
    } else {
      const nested = validateCaseObject(followUpRaw, `${path}.followUp`, ctx, seenIds, id || 'parent');
      if (nested) {
        followUp = { ...nested, isFollowUp: true, parentCaseId: id || undefined, followUp: undefined };
      }
    }
  }

  const estimatedMinutes = ctx.number(o, 'estimatedMinutes', path, { min: 1, max: 15, optional: true, fallback: 3 });
  const xpReward = ctx.number(o, 'xpReward', path, { min: 10, max: 300, optional: true, fallback: defaults.xp });
  const coinReward = ctx.number(o, 'coinReward', path, { min: 5, max: 150, optional: true, fallback: defaults.coins });

  const base: ClinicalCase = {
    id,
    title: ctx.string(o, 'title', path, { max: 120 }),
    subtitle: ctx.string(o, 'subtitle', path, { optional: true, fallback: '', max: 200 }),
    specialty: ctx.enumValue(o, 'specialty', path, SPECIALTIES) as Specialty,
    difficulty,
    tags: ctx.stringArray(o, 'tags', path, { min: 0, max: 8, itemMax: 40, optional: true }),
    estimatedMinutes,
    xpReward,
    coinReward,
    createdBy: 'custom',
    ...content,
  };

  if (followUp) base.followUp = followUp;
  if (parentId !== undefined) {
    base.isFollowUp = true;
    base.parentCaseId = parentId;
  }
  return base;
}

/**
 * Validates already-parsed JSON (array of cases, or a single case object).
 * `existingIds` should contain every id already present in the app so collisions
 * are rejected with a clear message.
 */
export function validateCases(input: unknown, existingIds: Iterable<string> = []): ValidationResult {
  const ctx = new Ctx();
  const seenIds = new Set<string>(existingIds);

  let list: unknown[];
  if (Array.isArray(input)) {
    list = input;
  } else if (isRecord(input) && Array.isArray(input.cases)) {
    list = input.cases;
  } else if (isRecord(input)) {
    list = [input];
  } else {
    return { ok: false, errors: ['Root value must be a JSON array of case objects (or a single case object).'], warnings: [] };
  }

  if (list.length === 0) {
    return { ok: false, errors: ['The array is empty — add at least one case.'], warnings: [] };
  }
  if (list.length > VALIDATION_LIMITS.maxCasesPerImport) {
    return { ok: false, errors: [`Too many cases in one import (${list.length}). Import at most ${VALIDATION_LIMITS.maxCasesPerImport} at a time.`], warnings: [] };
  }

  const cases: ClinicalCase[] = [];
  list.forEach((item, i) => {
    const validated = validateCaseObject(item, `cases[${i}]`, ctx, seenIds);
    if (validated) cases.push(validated);
  });

  if (ctx.errors.length > 0) {
    return { ok: false, errors: ctx.errors, warnings: ctx.warnings };
  }
  if (cases.length !== list.length) {
    return { ok: false, errors: ['Some cases could not be parsed. Check the JSON structure.'], warnings: ctx.warnings };
  }
  return { ok: true, cases, warnings: ctx.warnings };
}

/** Parses raw text from the importer textarea and validates it. */
export function parseCasesJson(text: string, existingIds: Iterable<string> = []): ValidationResult {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { ok: false, errors: ['Nothing to import — paste a JSON array of cases first.'], warnings: [] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed) as unknown;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Invalid JSON';
    return { ok: false, errors: [`Invalid JSON: ${message}`], warnings: [] };
  }
  return validateCases(parsed, existingIds);
}
