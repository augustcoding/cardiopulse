import type { ClinicalCase } from '@/types/case';
import type { EvidenceSource } from '@/types/chat';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const FETCH_TIMEOUT_MS = 16_000;
const MAX_SOURCES = 6;

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'what', 'which', 'who', 'whom', 'where', 'when', 'why', 'how',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'about',
  'into', 'through', 'during', 'before', 'after', 'above', 'below', 'between',
  'and', 'or', 'but', 'if', 'then', 'than', 'that', 'this', 'these', 'those',
  'do', 'does', 'did', 'can', 'could', 'should', 'would', 'may', 'might', 'must',
  'i', 'me', 'my', 'we', 'our', 'you', 'your', 'patient', 'patients',
  'tell', 'explain', 'give', 'list', 'please', 'help', 'need', 'want', 'best',
  'latest', 'current', 'recommended', 'vs', 'versus', 'use', 'used', 'using',
  // Conversational & tutor filler words for in-case Pulse Consult
  'mean', 'means', 'meaning', 'define', 'definition', 'understand', 'confused', 'unsure',
  'brainstorm', 'idea', 'ideas', 'think', 'thinking', 'thought', 'thoughts',
  'suggest', 'suggests', 'suggesting', 'consider', 'considering', 'weigh', 'compare',
  'comparing', 'difference', 'walk', 'talk', 'discuss', 'check', 'look', 'looking',
  'next', 'step', 'steps', 'option', 'options', 'choice', 'choices', 'case', 'chart',
  'currently', 'now', 'here', 'today', 'far', 'yet', 'more', 'deeper', 'depth',
  'something', 'else', 'anything', 'really', 'actually', 'simply', 'briefly', 'quickly',
  'without', 'giving', 'away', 'answer', 'spoiler', 'spoilers', 'term', 'terms',
  'word', 'words', 'don', 'doesn', 'didn', 'isn', 'aren', 'wasn', 'weren', 'won',
  'couldn', 'shouldn', 'wouldn', 'cant', 'wont', 'dont', 'doesnt', 'didnt', 'isnt',
  'arent', 'whats', 'hows', 'whys', 'ordered', 'deserve', 'attention', 'prioritize',
  'argue', 'argues', 'against', 'leading', 'main', 'key', 'general', 'principles',
  'factors', 'guide', 'potentially', 'watch', 'concepts', 'purpose', 'utility', 'setting',
  'hypotheses', 'hypothesis', 'differentials', 'differential', 'presenting', 'presentation',
  'findings', 'finding', 'results', 'result', 'symptoms', 'symptom', 'pitfalls', 'pitfall',
  'interventions', 'intervention', 'comorbidities', 'comorbidity', 'complications', 'complication',
  'rationale', 'pathophysiology', 'vitals', 'vital', 'exam', 'bedside', 'tests', 'test',
  'investigation', 'investigations', 'stabilization', 'stabilisation', 'safety',
  'contraindications', 'contraindication', 'monitoring', 'screen', 'screening', 'urgent',
  'harmful', 'clinical', 'medical', 'flag', 'flags', 'yield',
]);

/** Generic clinical meta-words that should not dominate search specificity or local case matching. */
const GENERIC_CLINICAL_TERMS = new Set([
  'first', 'line', 'second', 'third', 'management', 'manage', 'treatment', 'treat', 'therapy',
  'diagnosis', 'diagnostic', 'criteria', 'workup', 'evaluation', 'approach', 'protocol', 'bundle',
  'guideline', 'guidelines', 'consensus', 'recommendation', 'recommendations', 'indication', 'indications',
  'dose', 'dosing', 'dosage', 'regimen', 'drug', 'drugs', 'medication', 'medications', 'agent', 'agents',
  'acute', 'chronic', 'severe', 'mild', 'moderate', 'uncomplicated', 'complicated', 'initial', 'emergent',
  'emergency', 'empiric', 'empirical', 'primary', 'secondary', 'adult', 'adults', 'women', 'men',
  'stage', 'grade', 'class', 'type', 'level', 'levels', 'changes', 'change', 'control', 'rate', 'rhythm',
  'serum', 'blood', 'plasma', 'urine', 'iv', 'oral', 'fluid', 'fluids', 'ecg', 'ekg', 'hour', 'hours',
  'day', 'days', 'pain', 'fever', 'shock', 'failure', 'disease', 'syndrome', 'disorder', 'flare',
  '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026', '2027',
]);

const NON_HUMAN_MARKERS = [
  'veterinary',
  'dogs',
  'cats',
  'canine',
  'feline',
  'equine',
  'bovine',
  'porcine',
  'ovine',
  'murine',
  'in mice',
  'in rats',
  'mouse model',
  'rat model',
  'animal model',
  'zebrafish',
];

const UK_TO_US_SPELLING: Readonly<Record<string, string>> = {
  hyperkalaemia: 'hyperkalemia',
  hypokalaemia: 'hypokalemia',
  hypernatraemia: 'hypernatremia',
  hyponatraemia: 'hyponatremia',
  hypercalcaemia: 'hypercalcemia',
  hypocalcaemia: 'hypocalcemia',
  hyperglycaemia: 'hyperglycemia',
  hypoglycaemia: 'hypoglycemia',
  hyperglycaemic: 'hyperglycemic',
  hypoglycaemic: 'hypoglycemic',
  oedema: 'edema',
  anaemia: 'anemia',
  haemorrhage: 'hemorrhage',
  haemorrhagic: 'hemorrhagic',
  diarrhoea: 'diarrhea',
  ischaemia: 'ischemia',
  ischaemic: 'ischemic',
  oesophageal: 'esophageal',
  oesophagus: 'esophagus',
  paediatric: 'pediatric',
  leukaemia: 'leukemia',
  haemolysis: 'hemolysis',
  haemodialysis: 'hemodialysis',
  haemodynamic: 'hemodynamic',
  haemodynamically: 'hemodynamically',
  necrotising: 'necrotizing',
  nebulised: 'nebulized',
  ketonaemia: 'ketonemia',
  glycaemic: 'glycemic',
  euglycaemic: 'euglycemic',
};

const ACRONYM_EXPANSIONS: Readonly<Record<string, string[]>> = {
  hhs: ['hyperosmolar', 'hyperglycemic', 'state'],
  dka: ['diabetic', 'ketoacidosis'],
  pe: ['pulmonary', 'embolism'],
  dvt: ['deep', 'vein', 'thrombosis'],
  vte: ['venous', 'thromboembolism'],
  afib: ['atrial', 'fibrillation'],
  af: ['atrial', 'fibrillation'],
  aki: ['acute', 'kidney', 'injury'],
  ckd: ['chronic', 'kidney', 'disease'],
  cap: ['community', 'acquired', 'pneumonia'],
  uti: ['urinary', 'tract', 'infection'],
  stemi: ['myocardial', 'infarction'],
  nstemi: ['myocardial', 'infarction'],
  acs: ['acute', 'coronary', 'syndrome'],
  hfref: ['heart', 'failure'],
  hfpef: ['heart', 'failure'],
  chf: ['heart', 'failure'],
  copd: ['chronic', 'obstructive', 'pulmonary'],
  ards: ['acute', 'respiratory', 'distress'],
  tia: ['transient', 'ischemic', 'attack'],
  ich: ['intracerebral', 'hemorrhage'],
  sah: ['subarachnoid', 'hemorrhage'],
  mi: ['myocardial', 'infarction'],
};

const HIGH_IMPACT_EXACT_OR_PREFIX = [
  'n engl j med',
  'the new england journal of medicine',
  'new england journal of medicine',
  'the lancet',
  'lancet',
  'jama',
  'bmj (clinical research ed.)',
  'nature medicine',
  'nat med',
  'annals of internal medicine',
  'ann intern med',
  'circulation',
  'european heart journal',
  'eur heart j',
  'journal of the american college of cardiology',
  'j am coll cardiol',
  'jacc',
  'diabetes care',
  'chest',
  'american journal of respiratory and critical care medicine',
  'am j respir crit care med',
  'intensive care medicine',
  'intensive care med',
  'critical care medicine',
  'crit care med',
  'gastroenterology',
  'hepatology',
  'gut',
  'neurology',
  'stroke',
  'kidney international',
  'kidney int',
  'journal of the american society of nephrology',
  'j am soc nephrol',
  'american journal of kidney diseases',
  'am j kidney dis',
  'clinical infectious diseases',
  'clin infect dis',
  'cochrane database of systematic reviews',
  'cochrane database syst rev',
  'annals of emergency medicine',
  'ann emerg med',
  'europace',
  'diabetologia',
  'thyroid',
];

export interface EvidenceRetrievalResult {
  queryUsed: string;
  sources: EvidenceSource[];
  onlineAttempted: boolean;
  onlineFailed: boolean;
  onlineError?: string;
}

interface RankedCandidate extends Omit<EvidenceSource, 'index'> {
  citedByCount: number;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Decodes HTML entities first, then strips HTML/XML tags and normalises whitespace. */
export function cleanAbstractText(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ge;|&#8805;/gi, '≥')
    .replace(/&le;|&#8804;/gi, '≤')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cleans overly verbose PubMed journal subtitles (e.g. "Europace : European pacing..."). */
export function cleanJournalTitle(raw: string): string {
  const cleaned = cleanAbstractText(raw)
    .replace(/\s*:\s+.*$/, '')
    .replace(/\s*=\s+.*$/, '')
    .replace(/\s*\([^)]*:\s*\d{4}\)$/, '')
    .trim();
  return cleaned.length > 0 ? cleaned : 'PubMed Indexed Journal';
}

/** Checks whether a journal name matches flagship peer-reviewed clinical journals. */
export function isHighImpactJournal(journal: string): boolean {
  const lower = cleanJournalTitle(journal).toLowerCase();
  if (!lower) return false;
  if (lower === 'bmj') return true;
  if (lower.startsWith('bmj open')) return false;
  return HIGH_IMPACT_EXACT_OR_PREFIX.some((j) => lower === j || lower.startsWith(`${j} `));
}

function isNonHumanStudy(title: string, journal: string): boolean {
  const hay = `${title} ${journal}`.toLowerCase();
  return NON_HUMAN_MARKERS.some((m) => hay.includes(m));
}

function normalizeToken(word: string): string {
  const lower = word.toLowerCase();
  return UK_TO_US_SPELLING[lower] ?? lower;
}

/** Tokenizes text into normalized lowercase biomedical tokens (splitting slashes & hyphens). */
function extractNormalizedTokens(text: string): string[] {
  const cleaned = text
    .replace(/[\/\\\-–—?!.,;:()[\]{}"'⁺⁻]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of cleaned.split(' ')) {
    const norm = normalizeToken(raw);
    if (norm.length <= 1 || STOP_WORDS.has(norm)) continue;
    if (/^\d+(?:\.\d+)?$/.test(norm) && !/^20\d{2}$/.test(norm)) continue;
    if (!seen.has(norm)) {
      seen.add(norm);
      out.push(norm);
    }
  }
  return out;
}

/** Extracts specific disease/drug/clinical entity terms (excluding generic meta-words). */
export function extractCoreMedicalTerms(question: string): string[] {
  const tokens = extractNormalizedTokens(question);
  const specific: string[] = [];
  const seen = new Set<string>();

  const pushTerm = (term: string): void => {
    if (!seen.has(term) && term.length >= 2) {
      seen.add(term);
      specific.push(term);
    }
  };

  for (const t of tokens) {
    const expanded = ACRONYM_EXPANSIONS[t];
    if (expanded) {
      for (const e of expanded) {
        if (!GENERIC_CLINICAL_TERMS.has(e)) pushTerm(e);
      }
      continue;
    }
    if (!GENERIC_CLINICAL_TERMS.has(t)) {
      pushTerm(t);
    }
  }
  return specific;
}

const STANDALONE_TERM_INTENT_RE =
  /\b(what\s+(is|are|does|do)\b|define\b|meaning\s+of\b|explain\s+(the\s+)?(term|word|concept)\b|don'?t\s+understand\b|unfamiliar\s+with\b)/i;

const CLINICAL_ACTION_INTENT_RE =
  /\b(treatment|manage|management|diagnosis|diagnostic|guideline|guidelines|consensus|thrombolysis|anticoagulation|antibiotics|dosing|dose|regimen|criteria|workup|protocol|first-line|second-line)\b/i;

const DEICTIC_CASE_REF_RE =
  /\b(this\s+(patient|case|presentation|ecg|xray|x-ray|ct|chart|result|lab)|here|these\s+(vitals|labs|results|findings)|my\s+patient|ordered\s+so\s+far)\b/i;

/**
 * Returns true when the learner is asking to define/explain a standalone medical term
 * (e.g. "What does pulsus paradoxus mean?"), so search stays focused on that term
 * instead of mixing in prior chat or active-case context.
 */
export function isStandaloneTermQuery(question: string): boolean {
  if (extractCoreMedicalTerms(question).length < 1) return false;
  if (DEICTIC_CASE_REF_RE.test(question)) return false;
  if (/\b(mean|means|meaning|define|definition|don'?t\s+understand|unfamiliar\s+with|explain\s+(the\s+)?(term|word|concept))\b/i.test(question)) {
    return true;
  }
  return STANDALONE_TERM_INTENT_RE.test(question) && !CLINICAL_ACTION_INTENT_RE.test(question);
}

/** Builds a clean, PubMed/Europe PMC–friendly biomedical search query from natural language. */
export function buildClinicalSearchQuery(
  question: string,
  priorTopicContext?: string,
  fallbackContext?: string,
): string {
  const core = extractCoreMedicalTerms(question);
  const allTokens = extractNormalizedTokens(question);

  // Standalone term lookups stay strictly focused on the term itself.
  if (isStandaloneTermQuery(question)) {
    return core.slice(0, 4).join(' ');
  }

  // If this looks like a short or deictic follow-up, inherit topic terms from prior turn then case anchor
  const mergedCore = [...core];
  if (mergedCore.length < 2 && priorTopicContext) {
    for (const pt of extractCoreMedicalTerms(priorTopicContext)) {
      if (!mergedCore.includes(pt)) mergedCore.push(pt);
      if (mergedCore.length >= 4) break;
    }
  }
  if (mergedCore.length < 2 && fallbackContext) {
    for (const ft of extractCoreMedicalTerms(fallbackContext)) {
      if (!mergedCore.includes(ft)) mergedCore.push(ft);
      if (mergedCore.length >= 4) break;
    }
  }

  // Pick up to 4 highest-signal specific medical terms + at most 1 useful clinical intent word
  const queryTerms = mergedCore.slice(0, 4);
  if (queryTerms.length < 5) {
    const intent = allTokens.find((t) =>
      ['guideline', 'guidelines', 'consensus', 'treatment', 'management', 'diagnosis', 'thrombolysis', 'anticoagulation', 'antibiotics', 'dosing'].includes(t),
    );
    if (intent && !queryTerms.includes(intent)) {
      queryTerms.push(intent);
    }
  }

  if (queryTerms.length > 0) return queryTerms.join(' ');
  return allTokens.slice(0, 5).join(' ');
}

function buildBroadFallbackQuery(
  question: string,
  priorTopicContext?: string,
  fallbackContext?: string,
): string {
  const core = extractCoreMedicalTerms(question);
  if (isStandaloneTermQuery(question)) return core.slice(0, 3).join(' ');
  if (core.length >= 2) return core.slice(0, 3).join(' ');
  const merged = [...core];
  if (priorTopicContext) {
    for (const pt of extractCoreMedicalTerms(priorTopicContext)) {
      if (!merged.includes(pt)) merged.push(pt);
    }
  }
  if (merged.length < 2 && fallbackContext) {
    for (const ft of extractCoreMedicalTerms(fallbackContext)) {
      if (!merged.includes(ft)) merged.push(ft);
    }
  }
  if (merged.length >= 2) return merged.slice(0, 3).join(' ');
  return buildClinicalSearchQuery(question, priorTopicContext, fallbackContext);
}

function inferEvidenceBadge(pubTypes: string[], title: string): string {
  const joined = `${pubTypes.join(' ')} ${title}`.toLowerCase();
  if (joined.includes('practice guideline') || joined.includes('guideline') || joined.includes('consensus')) {
    return 'Clinical Guideline';
  }
  if (joined.includes('meta-analysis') || joined.includes('systematic review') || joined.includes('cochrane')) {
    return 'Systematic Review';
  }
  if (joined.includes('randomized controlled trial') || joined.includes('clinical trial')) {
    return 'Clinical Trial';
  }
  if (joined.includes('review')) {
    return 'Peer-Reviewed Review';
  }
  return 'Peer-Reviewed Study';
}

function truncateExcerpt(text: string, maxChars = 850): string {
  const cleaned = cleanAbstractText(text);
  if (cleaned.length <= maxChars) return cleaned;
  const cut = cleaned.slice(0, maxChars);
  const lastPeriod = cut.lastIndexOf('. ');
  if (lastPeriod > maxChars * 0.55) {
    return cut.slice(0, lastPeriod + 1);
  }
  return `${cut.trimEnd()}…`;
}

async function fetchWithTimeout(fetcher: FetchLike, url: string, accept = 'application/json'): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    return await fetcher(url, {
      method: 'GET',
      headers: { Accept: accept },
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function rankCandidates(candidates: RankedCandidate[], queryTerms: readonly string[]): Omit<EvidenceSource, 'index'>[] {
  const meaningfulTerms = queryTerms.filter((t) => t.length >= 3);

  const scored: { score: number; candidate: RankedCandidate }[] = [];
  for (const c of candidates) {
    const titleLower = c.title.toLowerCase();
    const absLower = c.abstractExcerpt.toLowerCase();
    let titleHits = 0;
    let absHits = 0;
    let score = 0;

    // 1. Topical match in title & abstract (prevents unrelated full-text footnote hits)
    for (const term of meaningfulTerms) {
      if (titleLower.includes(term)) {
        titleHits += 1;
        score += 9;
      } else if (absLower.includes(term)) {
        absHits += 1;
        score += 2.5;
      }
    }

    // Drop articles that only matched in buried full-text footnotes and not in title/abstract
    if (meaningfulTerms.length > 0 && titleHits === 0 && absHits === 0) {
      continue;
    }

    // Bonus for hitting multiple specific query concepts in the title
    if (titleHits >= 2) score += 5;

    // 2. Evidence hierarchy
    if (c.evidenceBadge === 'Clinical Guideline') score += 6;
    else if (c.evidenceBadge === 'Systematic Review') score += 5;
    else if (c.evidenceBadge === 'Clinical Trial') score += 3.5;
    else if (c.evidenceBadge === 'Peer-Reviewed Review') score += 2;

    // 3. Journal impact & peer-review rigour
    if (c.isHighImpactJournal) score += 4;
    const jLower = c.journal.toLowerCase();
    if (jLower === 'cureus' || jLower.includes('case reports')) score -= 4;

    // 4. Recency & citation weight
    const yr = Number(c.year);
    if (Number.isFinite(yr)) {
      if (yr >= 2020) score += 2;
      else if (yr >= 2016) score += 1;
      else if (yr < 2010) score -= 2;
    }
    if (c.citedByCount >= 100) score += 3;
    else if (c.citedByCount >= 25) score += 2;
    else if (c.citedByCount >= 5) score += 1;

    scored.push({ score, candidate: c });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map(({ candidate }) => {
    const { citedByCount: _drop, ...source } = candidate;
    return source;
  });
}

/** Parses Europe PMC JSON results into verified human clinical EvidenceSource entries (excludes preprints & veterinary/animal studies). */
export function parseEuropePmcResults(raw: unknown, queryTerms: readonly string[] = []): Omit<EvidenceSource, 'index'>[] {
  if (!isRecord(raw) || !isRecord(raw.resultList) || !Array.isArray(raw.resultList.result)) {
    return [];
  }

  const out: RankedCandidate[] = [];
  const seenIds = new Set<string>();

  for (const item of raw.resultList.result) {
    if (!isRecord(item)) continue;
    const src = typeof item.source === 'string' ? item.source.toUpperCase() : '';
    // Strictly exclude unreviewed preprints (PPR)
    if (src === 'PPR') continue;

    const title = typeof item.title === 'string' ? cleanAbstractText(item.title) : '';
    const abstractText = typeof item.abstractText === 'string' ? cleanAbstractText(item.abstractText) : '';
    if (!title || abstractText.length < 40) continue;

    const pmid = typeof item.pmid === 'string' && item.pmid.trim().length > 0 ? item.pmid.trim() : undefined;
    const doi = typeof item.doi === 'string' && item.doi.trim().length > 0 ? item.doi.trim() : undefined;
    const pmcid = typeof item.pmcid === 'string' && item.pmcid.trim().length > 0 ? item.pmcid.trim() : undefined;

    // Require at least a PubMed ID, PMCID, or DOI so the source is independently verifiable
    if (!pmid && !pmcid && !doi) continue;

    const id = pmid ? `PMID:${pmid}` : pmcid ? `PMCID:${pmcid}` : `DOI:${doi!}`;
    if (seenIds.has(id)) continue;

    let rawJournal = '';
    if (isRecord(item.journalInfo) && isRecord(item.journalInfo.journal) && typeof item.journalInfo.journal.title === 'string') {
      rawJournal = item.journalInfo.journal.title.trim();
    } else if (typeof item.journalTitle === 'string') {
      rawJournal = item.journalTitle.trim();
    }
    const journal = cleanJournalTitle(rawJournal);

    // Exclude veterinary and pure animal-model papers
    if (isNonHumanStudy(title, journal)) continue;

    seenIds.add(id);

    const authors = typeof item.authorString === 'string' && item.authorString.trim().length > 0
      ? item.authorString.trim().replace(/\.$/, '')
      : 'Peer-reviewed authors';

    const year = typeof item.pubYear === 'string' && /^\d{4}$/.test(item.pubYear.trim())
      ? item.pubYear.trim()
      : 'n.d.';

    const pubTypes: string[] = [];
    if (isRecord(item.pubTypeList) && Array.isArray(item.pubTypeList.pubType)) {
      for (const pt of item.pubTypeList.pubType) {
        if (typeof pt === 'string') pubTypes.push(pt);
      }
    }

    const citedByCount = typeof item.citedByCount === 'number' && Number.isFinite(item.citedByCount) ? item.citedByCount : 0;

    const url = pmid
      ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
      : pmcid
        ? `https://europepmc.org/article/PMC/${pmcid.replace(/^PMC/i, '')}`
        : `https://doi.org/${doi!}`;

    out.push({
      id,
      sourceType: pmid ? 'pubmed' : 'europepmc',
      title,
      authors,
      journal,
      year,
      ...(pmid ? { pmid } : {}),
      ...(doi ? { doi } : {}),
      url,
      evidenceBadge: inferEvidenceBadge(pubTypes, title),
      abstractExcerpt: truncateExcerpt(abstractText, 850),
      isHighImpactJournal: isHighImpactJournal(journal),
      citedByCount,
    });
  }

  return rankCandidates(out, queryTerms);
}

/**
 * Searches Europe PMC (indexing all PubMed/MEDLINE & PMC peer-reviewed articles).
 * Runs a high-evidence guideline/review/RCT pass alongside a cited peer-reviewed pass,
 * strictly excluding preprints, case reports, and non-human veterinary studies.
 */
export async function searchEuropePmc(
  clinicalQuery: string,
  fetcher: FetchLike = fetch,
  limit = 5,
  rankingTerms: readonly string[] = [],
): Promise<Omit<EvidenceSource, 'index'>[]> {
  if (!clinicalQuery.trim()) return [];
  const baseFilter =
    `(${clinicalQuery}) AND (SRC:MED OR SRC:PMC) AND HAS_ABSTRACT:Y AND LANG:eng AND NOT PUB_TYPE:"Case Reports"`;

  const highEvidenceFilter =
    `${baseFilter} AND (PUB_TYPE:"Practice Guideline" OR PUB_TYPE:"Guideline" OR PUB_TYPE:"Consensus Development Conference" OR PUB_TYPE:"Systematic Review" OR PUB_TYPE:"Meta-Analysis" OR PUB_TYPE:"Randomized Controlled Trial" OR TITLE:guideline OR TITLE:consensus)`;

  const highEvUrl =
    `https://www.ebi.ac.uk/europepmc/webservices/rest/search` +
    `?query=${encodeURIComponent(highEvidenceFilter)}&format=json&resultType=core&pageSize=8`;

  const citedUrl =
    `https://www.ebi.ac.uk/europepmc/webservices/rest/search` +
    `?query=${encodeURIComponent(`${baseFilter} AND PUB_YEAR:[2016 TO 2030]`)}&format=json&resultType=core&pageSize=8&sort=CITED desc`;

  const [highRes, citedRes] = await Promise.allSettled([
    fetchWithTimeout(fetcher, highEvUrl),
    fetchWithTimeout(fetcher, citedUrl),
  ]);

  const combinedRaw: unknown[] = [];
  let anySuccess = false;
  let lastError: Error | null = null;

  for (const outcome of [highRes, citedRes]) {
    if (outcome.status === 'fulfilled') {
      if (outcome.value.ok) {
        anySuccess = true;
        const data = (await outcome.value.json()) as unknown;
        if (isRecord(data) && isRecord(data.resultList) && Array.isArray(data.resultList.result)) {
          combinedRaw.push(...data.resultList.result);
        }
      } else {
        lastError = new Error(`Europe PMC returned HTTP ${outcome.value.status}`);
      }
    } else {
      lastError = outcome.reason instanceof Error ? outcome.reason : new Error('Europe PMC request failed');
    }
  }

  if (!anySuccess && lastError) {
    throw lastError;
  }

  return parseEuropePmcResults({ resultList: { result: combinedRaw } }, rankingTerms).slice(0, limit);
}

/** Parses PubMed `efetch` XML response into full-abstract verified sources. */
export function parsePubMedXml(xml: string, rankingTerms: readonly string[] = []): Omit<EvidenceSource, 'index'>[] {
  const articles = xml.match(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/g) ?? [];
  const out: RankedCandidate[] = [];

  for (const block of articles) {
    const pmid = block.match(/<PMID[^>]*>(\d+)<\/PMID>/)?.[1]?.trim();
    const rawTitle = block.match(/<ArticleTitle>([\s\S]*?)<\/ArticleTitle>/)?.[1] ?? '';
    const title = cleanAbstractText(rawTitle);
    const abstractMatches = Array.from(block.matchAll(/<AbstractText([^>]*)>([\s\S]*?)<\/AbstractText>/g));
    const abstractParts = abstractMatches
      .map((m) => {
        const label = m[1]?.match(/Label="([^"]+)"/i)?.[1];
        const body = cleanAbstractText(m[2] ?? '');
        if (!body) return '';
        return label ? `${label}: ${body}` : body;
      })
      .filter(Boolean);
    const abstractText = abstractParts.join(' ');
    if (!pmid || !title || abstractText.length < 40) continue;

    const rawJournal = block.match(/<Journal>[\s\S]*?<Title>([\s\S]*?)<\/Title>/)?.[1] ?? '';
    const journal = cleanJournalTitle(rawJournal);
    if (isNonHumanStudy(title, journal)) continue;

    const year =
      block.match(/<PubDate>[\s\S]*?<Year>(\d{4})<\/Year>/)?.[1] ??
      block.match(/<PubDate>[\s\S]*?<MedlineDate>[^<]*?(\d{4})/)?.[1] ??
      'n.d.';
    const doi = block.match(/<ArticleId IdType="doi">([^<]+)<\/ArticleId>/)?.[1]?.trim();

    const authorMatches = Array.from(block.matchAll(/<Author[^>]*>[\s\S]*?<LastName>([^<]+)<\/LastName>(?:[\s\S]*?<Initials>([^<]+)<\/Initials>)?[\s\S]*?<\/Author>/g));
    const authorNames = authorMatches.slice(0, 4).map((m) => `${m[1]?.trim() ?? ''}${m[2] ? ` ${m[2].trim()}` : ''}`.trim()).filter(Boolean);
    const authors = authorNames.length > 0 ? `${authorNames.join(', ')}${authorMatches.length > 4 ? ' et al.' : ''}` : 'Peer-reviewed authors';

    const pubTypes = Array.from(block.matchAll(/<PublicationType[^>]*>([^<]+)<\/PublicationType>/g)).map((m) => cleanAbstractText(m[1] ?? ''));

    out.push({
      id: `PMID:${pmid}`,
      sourceType: 'pubmed',
      title,
      authors,
      journal,
      year,
      pmid,
      ...(doi ? { doi } : {}),
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      evidenceBadge: inferEvidenceBadge(pubTypes, title),
      abstractExcerpt: truncateExcerpt(abstractText, 850),
      isHighImpactJournal: isHighImpactJournal(journal),
      citedByCount: 0,
    });
  }

  return rankCandidates(out, rankingTerms);
}

/** Fallback search via NCBI PubMed E-utilities (`esearch` + `efetch` XML with full abstracts). */
export async function searchPubMedWithAbstracts(
  clinicalQuery: string,
  fetcher: FetchLike = fetch,
  limit = 5,
  rankingTerms: readonly string[] = [],
): Promise<Omit<EvidenceSource, 'index'>[]> {
  if (!clinicalQuery.trim()) return [];
  const searchUrl =
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi` +
    `?db=pubmed&retmode=json&retmax=${Math.min(limit + 3, 8)}&sort=relevance&term=${encodeURIComponent(`${clinicalQuery} AND hasabstract[text] AND english[la] AND humans[mh]`)}`;
  const searchRes = await fetchWithTimeout(fetcher, searchUrl);
  if (!searchRes.ok) throw new Error(`PubMed search returned HTTP ${searchRes.status}`);
  const searchJson = (await searchRes.json()) as unknown;
  if (!isRecord(searchJson) || !isRecord(searchJson.esearchresult) || !Array.isArray(searchJson.esearchresult.idlist)) {
    return [];
  }
  const pmids = searchJson.esearchresult.idlist.filter((id): id is string => typeof id === 'string' && /^\d+$/.test(id));
  if (pmids.length === 0) return [];

  const fetchUrl =
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi` +
    `?db=pubmed&retmode=xml&id=${pmids.join(',')}`;
  const xmlRes = await fetchWithTimeout(fetcher, fetchUrl, 'application/xml, text/xml');
  if (!xmlRes.ok) throw new Error(`PubMed efetch returned HTTP ${xmlRes.status}`);
  const xml = await xmlRes.text();
  return parsePubMedXml(xml, rankingTerms).slice(0, limit);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWordMatch(haystack: string, term: string): boolean {
  if (term.length < 3) return false;
  const rx = new RegExp(`\\b${escapeRegExp(term)}`, 'i');
  return rx.test(haystack);
}

/**
 * Searches CardioPulse's built-in + imported peer-reviewed case bank (100% offline verified fallback).
 * Strictly requires at least one specific disease/drug term to match the case's diagnosis, title,
 * subtitle, or tags so unrelated conditions are never injected as sources.
 */
export function searchLocalCaseBank(
  question: string,
  allCases: readonly ClinicalCase[],
  limit = 2,
  priorTopicContext?: string,
  excludeCaseIds?: readonly string[],
): Omit<EvidenceSource, 'index'>[] {
  const excluded = excludeCaseIds && excludeCaseIds.length > 0 ? new Set(excludeCaseIds) : null;
  let specificTerms = extractCoreMedicalTerms(question);
  if (specificTerms.length < 1 && priorTopicContext && !isStandaloneTermQuery(question)) {
    specificTerms = extractCoreMedicalTerms(priorTopicContext);
  }
  if (specificTerms.length === 0) return [];

  const scored: { score: number; c: ClinicalCase }[] = [];
  for (const c of allCases) {
    if (excluded?.has(c.id)) continue;
    const correctDx = c.differentials.find((d) => d.id === c.correctDiagnosisId)?.label ?? '';
    const primaryHay = extractNormalizedTokens(`${c.title} ${c.subtitle} ${correctDx} ${c.tags.join(' ')}`).join(' ');
    const bodyHay = extractNormalizedTokens(`${c.explanation} ${c.keyPoints.join(' ')}`).join(' ');

    let primaryHits = 0;
    let bodyHits = 0;
    let score = 0;

    for (const term of specificTerms) {
      if (hasWordMatch(primaryHay, term)) {
        primaryHits += 1;
        score += 5;
      } else if (hasWordMatch(bodyHay, term)) {
        bodyHits += 1;
        score += 1.5;
      }
    }

    // Strict relevance gate: must match at least one specific disease/drug term in primary diagnosis/title/tags
    if (primaryHits >= 1 && (primaryHits >= 2 || primaryHits + bodyHits >= Math.min(2, specificTerms.length))) {
      scored.push({ score, c });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ c }) => {
    const dxLabel = c.differentials.find((d) => d.id === c.correctDiagnosisId)?.label ?? c.title;
    const keyBullets = c.keyPoints.slice(0, 3).join(' ');
    const excerpt = truncateExcerpt(`${c.explanation} Key clinical points: ${keyBullets}`, 850);
    return {
      id: `CASE:${c.id}`,
      sourceType: 'guideline_bank' as const,
      title: `${dxLabel} — ${c.title}`,
      authors: 'CardioPulse Peer-Reviewed Case Bank',
      journal: `${c.specialty} · Verified Guideline Summary`,
      year: '2026',
      url: `cardiopulse://case/${c.id}`,
      evidenceBadge: 'Verified Case Bank',
      abstractExcerpt: excerpt,
      isHighImpactJournal: false,
    };
  });
}

export interface RetrieveEvidenceOptions {
  /** Spoiler-safe topic anchor from the active case used only when the question lacks specific medical terms. */
  caseFallbackContext?: string;
  /** Case IDs excluded from local case-bank matching (prevents spoiling active or linked follow-up cases). */
  excludeCaseIds?: readonly string[];
}

/**
 * Retrieves verified peer-reviewed clinical evidence from Europe PMC (PubMed/MEDLINE)
 * using guideline + highly-cited parallel passes, progressive relaxation, NCBI PubMed
 * `efetch` XML fallback, and strictly matched verified local case-bank references.
 */
export async function retrieveVerifiedEvidence(
  question: string,
  allCases: readonly ClinicalCase[],
  fetcher: FetchLike = fetch,
  priorTopicContext?: string,
  options?: RetrieveEvidenceOptions,
): Promise<EvidenceRetrievalResult> {
  const fallbackContext = options?.caseFallbackContext;
  const focusedQuery = buildClinicalSearchQuery(question, priorTopicContext, fallbackContext);
  const broadQuery = buildBroadFallbackQuery(question, priorTopicContext, fallbackContext);

  let rankingTerms: string[];
  if (isStandaloneTermQuery(question)) {
    rankingTerms = extractCoreMedicalTerms(question);
  } else {
    const core = extractCoreMedicalTerms(question);
    const merged = [...core];
    if (merged.length < 2 && priorTopicContext) {
      for (const pt of extractCoreMedicalTerms(priorTopicContext)) {
        if (!merged.includes(pt)) merged.push(pt);
      }
    }
    if (merged.length < 2 && fallbackContext) {
      for (const ft of extractCoreMedicalTerms(fallbackContext)) {
        if (!merged.includes(ft)) merged.push(ft);
      }
    }
    rankingTerms = merged;
  }

  if (!focusedQuery) {
    return { queryUsed: '', sources: [], onlineAttempted: false, onlineFailed: false };
  }

  let onlineSources: Omit<EvidenceSource, 'index'>[] = [];
  let queryUsed = focusedQuery;
  let onlineFailed = false;
  let onlineError: string | undefined;

  const mergeUnique = (
    existing: Omit<EvidenceSource, 'index'>[],
    incoming: Omit<EvidenceSource, 'index'>[],
  ): Omit<EvidenceSource, 'index'>[] => {
    const seen = new Set(existing.map((s) => s.id));
    const merged = [...existing];
    for (const item of incoming) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  };

  try {
    onlineSources = await searchEuropePmc(focusedQuery, fetcher, 5, rankingTerms);
    // Progressive relaxation: if focused query yielded < 3 peer-reviewed articles, broaden to core entities
    if (onlineSources.length < 3 && broadQuery && broadQuery !== focusedQuery) {
      const broadened = await searchEuropePmc(broadQuery, fetcher, 5, rankingTerms);
      if (broadened.length > 0) {
        onlineSources = mergeUnique(onlineSources, broadened).slice(0, 5);
        if (broadened.length >= onlineSources.length) {
          queryUsed = broadQuery;
        }
      }
    }
    if (onlineSources.length === 0) {
      onlineSources = await searchPubMedWithAbstracts(broadQuery || focusedQuery, fetcher, 5, rankingTerms);
    }
  } catch (err) {
    // Fallback to NCBI PubMed E-utilities with full XML abstracts
    try {
      onlineSources = await searchPubMedWithAbstracts(broadQuery || focusedQuery, fetcher, 5, rankingTerms);
      queryUsed = broadQuery || focusedQuery;
    } catch (err2) {
      onlineFailed = true;
      const msg = err2 instanceof Error ? err2.message : err instanceof Error ? err.message : 'Network error';
      onlineError = msg.toLowerCase().includes('abort')
        ? 'Medical literature search timed out.'
        : 'Could not reach PubMed / Europe PMC (offline or connection unavailable).';
    }
  }

  const localMatches = searchLocalCaseBank(
    question,
    allCases,
    onlineSources.length === 0 ? 3 : 1,
    priorTopicContext,
    options?.excludeCaseIds,
  );

  const combined = [...onlineSources, ...localMatches].slice(0, MAX_SOURCES);
  const indexed: EvidenceSource[] = combined.map((s, i) => ({
    ...s,
    index: i + 1,
  }));

  return {
    queryUsed,
    sources: indexed,
    onlineAttempted: true,
    onlineFailed,
    ...(onlineError ? { onlineError } : {}),
  };
}

/** Extracts unique sorted valid 1-based citation numbers referenced in an assistant answer. */
export function extractCitedIndices(text: string, maxIndex: number): number[] {
  const found = new Set<number>();
  const regex = /\[(\d+(?:\s*,\s*\d+)*)\]/g;
  let match: RegExpExecArray | null = regex.exec(text);
  while (match !== null) {
    const inner = match[1] ?? '';
    for (const part of inner.split(',')) {
      const n = Number(part.trim());
      if (Number.isInteger(n) && n >= 1 && n <= maxIndex) {
        found.add(n);
      }
    }
    match = regex.exec(text);
  }
  return Array.from(found).sort((a, b) => a - b);
}

/** Removes any hallucinated out-of-range bracket citations (e.g. [9] when only 4 sources exist). */
export function sanitizeCitations(text: string, maxIndex: number): string {
  return text.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (_full, inner: string) => {
    const valid = inner
      .split(',')
      .map((p) => Number(p.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= maxIndex);
    if (valid.length === 0) return '';
    return valid.map((n) => `[${n}]`).join('');
  });
}

function pickKeySentence(excerpt: string, queryTerms: readonly string[]): string {
  const cleaned = excerpt.replace(
    /\b(?:BACKGROUND|OBJECTIVE|OBJECTIVES|PURPOSE|AIMS?|METHODS?|RESULTS?|CONCLUSIONS?|IMPORTANCE|CONTEXT|SUMMARY)\s*:\s*/gi,
    '',
  );
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 35);
  if (sentences.length === 0) return cleaned.slice(0, 280);

  let best = sentences[0]!;
  let bestScore = -1;
  for (const s of sentences) {
    const lower = s.toLowerCase();
    let score = 0;
    for (const t of queryTerms) {
      if (t.length >= 3 && lower.includes(t)) score += 2;
    }
    if (
      /\b(recommend|first-line|treatment|manage|indicat|diagnos|threshold|mg|mmol|units\/kg|mortality|benefit|guideline|conclu|target|administer|stabilis|stabiliz|infusion)/i.test(
        s,
      )
    ) {
      score += 3;
    }
    if (/\b(we searched|medline|pubmed|cochrane|database|retrospective analysis|electronic health records)\b/i.test(lower)) {
      score -= 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best.length > 340 ? `${best.slice(0, 337)}…` : best;
}

/**
 * Formats a scannable clinical answer purely from verified retrieved sources
 * without needing any LLM API key.
 */
export function buildVerifiedEvidenceAnswer(
  question: string,
  sources: readonly EvidenceSource[],
  offlineNote?: string,
): string {
  if (sources.length === 0) {
    return (
      '**Insufficient Verified Evidence Found**\n\n' +
      'I could not retrieve peer-reviewed literature matching your query. Because this assistant answers strictly from verified medical sources, I will not generate an unverified answer.\n\n' +
      '- Try using specific medical terms (e.g. drug name, condition, or guideline).\n' +
      '- Check your internet connection so PubMed and Europe PMC can be searched.'
    );
  }

  const terms = extractCoreMedicalTerms(question);
  const top = sources[0]!;
  const leadSentence = pickKeySentence(top.abstractExcerpt, terms);

  const lines: string[] = [];
  lines.push('**Verified Evidence Summary**');
  lines.push(`${leadSentence} [${top.index}]`);
  lines.push('');
  lines.push('**Key Findings from Peer-Reviewed Literature**');

  for (const src of sources) {
    const highlight = pickKeySentence(src.abstractExcerpt, terms);
    lines.push(`- **${src.journal} (${src.year}) — ${src.evidenceBadge}:** ${highlight} [${src.index}]`);
  }

  if (offlineNote) {
    lines.push('');
    lines.push(`**Note:** ${offlineNote}`);
  }

  return lines.join('\n');
}
