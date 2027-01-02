/**
 * CardioPulse case schema.
 * Everything here is plain, serialisable data so cases can be authored as
 * TypeScript modules (seed bank) or imported at runtime as JSON (Case Bank Manager).
 */

export const SPECIALTIES = [
  'Cardiology',
  'Pulmonology',
  'Endocrinology',
  'Gastroenterology',
  'Infectious Disease',
  'Neurology',
  'Emergency',
  'Surgery',
] as const;
export type Specialty = (typeof SPECIALTIES)[number];

export const DIFFICULTIES = ['Intern', 'Resident', 'Attending'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const CASE_SETTINGS = ['Emergency Room', 'Ward', 'OPD', 'ICU'] as const;
export type CaseSetting = (typeof CASE_SETTINGS)[number];

export const TEST_CATEGORIES = ['Bedside', 'Labs', 'Imaging', 'Microbiology'] as const;
export type TestCategory = (typeof TEST_CATEGORIES)[number];

/** How much an investigation or management action is worth. */
export const VALUE_TIERS = ['essential', 'helpful', 'unnecessary', 'harmful'] as const;
export type ValueTier = (typeof VALUE_TIERS)[number];

export const IMAGE_MODALITIES = [
  'X-Ray',
  'ECG',
  'CT',
  'Ultrasound',
  'Echo',
  'MRI',
  'Endoscopy',
  'Clinical Photo',
] as const;
export type ImageModality = (typeof IMAGE_MODALITIES)[number];

/** Visual study attached to an investigation (bundled assetKey or remote HTTPS url). */
export interface InvestigationImage {
  /** Key in `CLINICAL_IMAGE_ASSETS` for offline bundled seed images. */
  assetKey?: string;
  /** Remote HTTPS image URL for `cases-feed/` or custom imported JSON cases. */
  url?: string;
  modality: ImageModality;
  /** Optional view/acquisition descriptor (e.g. "PA upright", "12-lead · 25 mm/s", "Axial contrast"). */
  view?: string;
  /** Open-license attribution (author, source, license). */
  attribution: string;
  /** Optional clickable source page URL (e.g. Wikimedia Commons / Radiopaedia). */
  sourceUrl?: string;
  /** Defaults to true: hides the written report initially so the user interprets the image first. */
  hideReportInitially?: boolean;
}

export type VitalStatus = 'normal' | 'abnormal' | 'critical';

export interface Vital {
  label: string;
  value: string;
  unit?: string;
  status: VitalStatus;
}

export interface ExamFinding {
  system: string;
  finding: string;
  abnormal: boolean;
}

export interface ChartNotes {
  allergies: string[];
  medications: string[];
  pastHistory: string[];
  socialHistory: string;
}

export interface PatientBrief {
  age: number;
  sex: 'Male' | 'Female';
  setting: CaseSetting;
  chiefComplaint: string;
  hpi: string;
  vitals: Vital[];
  examFindings: ExamFinding[];
  /** Short clinical pearl / nudge from a senior mentor, revealed on demand. */
  mentorInsight: string;
  chartNotes: ChartNotes;
}

export interface Investigation {
  id: string;
  name: string;
  category: TestCategory;
  value: ValueTier;
  /** Realistic result revealed as soon as the test is ordered (or on demand when `image` is present). */
  result: string;
  /** Teaching rationale shown in the score summary. */
  rationale: string;
  /** Optional visual study (X-ray, ECG, CT, ultrasound, echo, endoscopy) for interpret-first learning. */
  image?: InvestigationImage;
}

export interface DiagnosisOption {
  id: string;
  label: string;
  sublabel?: string;
}

export interface ComorbidityOption {
  id: string;
  label: string;
  detail?: string;
  /** Whether this is a true secondary finding for the case. */
  correct: boolean;
  rationale: string;
}

export interface ManagementOption {
  id: string;
  label: string;
  detail?: string;
  value: ValueTier;
  rationale: string;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
}

export interface Mcq {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  rationale: string;
}

export interface ClinicalCase {
  id: string;
  title: string;
  subtitle: string;
  specialty: Specialty;
  difficulty: Difficulty;
  tags: string[];
  estimatedMinutes: number;
  xpReward: number;
  coinReward: number;
  createdBy?: 'seed' | 'custom';
  /** True for a Part 2 "Patient Returns" case. */
  isFollowUp?: boolean;
  parentCaseId?: string;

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
  /** Optional playable Part 2 follow-up visit. */
  followUp?: ClinicalCase;
}

/** What the user chose inside the Case Player for one attempt. */
export interface CaseAnswers {
  orderedInvestigationIds: string[];
  selectedDiagnosisId: string | null;
  selectedComorbidityIds: string[];
  selectedManagementIds: string[];
}
