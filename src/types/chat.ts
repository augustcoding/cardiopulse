export type AiProvider = 'evidence_only' | 'gemini' | 'openai' | 'groq' | 'openrouter' | 'custom';

export interface AiChatSettings {
  provider: AiProvider;
  /** Stored only locally on device via AsyncStorage; sent only to the selected provider endpoint. */
  apiKey: string;
  /** Model identifier for the chosen provider (empty uses provider default). */
  model: string;
  /** Custom OpenAI-compatible chat completions URL (used when provider === 'custom'). */
  customEndpoint: string;
}

export type EvidenceSourceType = 'europepmc' | 'pubmed' | 'guideline_bank';

export interface EvidenceSource {
  /** 1-based index matching inline citations like [1], [2]. */
  index: number;
  id: string;
  sourceType: EvidenceSourceType;
  title: string;
  authors: string;
  journal: string;
  year: string;
  pmid?: string;
  doi?: string;
  url: string;
  evidenceBadge: string;
  abstractExcerpt: string;
  isHighImpactJournal: boolean;
}

export type AssistantResponseMode = 'rag_llm' | 'verified_evidence' | 'offline_bank' | 'no_evidence' | 'error';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  mode?: AssistantResponseMode;
  providerLabel?: string;
  sources?: EvidenceSource[];
  citedIndices?: number[];
  searchQueryUsed?: string;
  verificationNote?: string;
}

export type CaseConsultStep = 1 | 2 | 3 | 4 | 5;

export interface VisibleOrderedResult {
  id: string;
  name: string;
  category: string;
  result?: string;
  awaitingImageInterpretation?: boolean;
  modality?: string;
}

export interface CaseConsultContext {
  caseId: string;
  excludeCaseIds: string[];
  step: CaseConsultStep;
  stepName: string;
  stage: 'active' | 'review';
  title: string;
  specialty: string;
  difficulty: string;
  patientSummary: {
    age: number;
    sex: string;
    setting: string;
    chiefComplaint: string;
    hpi: string;
    vitals: string[];
    examFindings: string[];
    abnormalExamFindings: string[];
    allergies: string[];
    medications: string[];
    pastHistory: string[];
    socialHistory: string;
  };
  orderedResults: VisibleOrderedResult[];
  learnerDraftDiagnosis?: string;
  learnerDraftComorbidities?: string[];
  learnerDraftManagement?: string[];
  reviewSummary?: {
    confirmedDiagnosis: string;
    scorePercent: number;
    explanation: string;
    keyPoints: string[];
    pitfalls: string[];
  };
}
