import type { ClinicalCase } from '@/types/case';
import type { EvidenceSource } from '@/types/chat';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const FETCH_TIMEOUT_MS = 16_000;
const MAX_SOURCES = 6;

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'what', 'which', 'who', 'whom', 'where', 'when', 'why', 'how',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'about',
  'into', 'through', 'during', 'before', 'after', 'above', 'below',
  'and', 'or', 'but', 'if', 'then', 'than', 'that', 'this', 'these', 'those',
  'do', 'does', 'did', 'can', 'could', 'should', 'would', 'may', 'might', 'must',
  'i', 'me', 'my', 'we', 'our', 'you', 'your', 'patient', 'patients',
  'tell', 'explain', 'give', 'list', 'please', 'help', 'need', 'want', 'best',
  'latest', 'current', 'recommended', 'vs', 'versus',
]);

const HIGH_IMPACT_JOURNALS = [
  'n engl j med',
  'new england journal of medicine',
  'lancet',
  'jama',
  'bmj',
  'nature medicine',
  'nat med',
  'ann intern med',
  'annals of internal medicine',
  'circulation',
  'eur heart j',
  'european heart journal',
  'j am coll cardiol',
  'diabetes care',
  'chest',
  'am j respir crit care med',
  'intensive care med',
  'crit care med',
  'gastroenterology',
  'hepatology',
  'gut',
  'neurology',
  'stroke',
  'kidney int',
  'j am soc nephrol',
  'clin infect dis',
  'cochrane database syst rev',
  'ann emerg med',
];

export interface EvidenceRetrievalResult {
  queryUsed: string;
  sources: EvidenceSource[];
  onlineAttempted: boolean;
  onlineFailed: boolean;
  onlineError?: string;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Strips HTML tags and normalises whitespace from biomedical abstracts. */
export function cleanAbstractText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Checks whether a journal name matches major peer-reviewed clinical journals. */
export function isHighImpactJournal(journal: string): boolean {
  const lower = journal.trim().toLowerCase();
  if (!lower) return false;
  return HIGH_IMPACT_JOURNALS.some((j) => lower === j || lower.startsWith(`${j} `) || lower.includes(j));
}

/** Extracts focused biomedical search terms from a natural-language clinical question. */
export function buildClinicalSearchQuery(question: string): string {
  const cleaned = question
    .replace(/[?!.,;:()[\]{}"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';

  const tokens = cleaned.split(' ').filter((w) => {
    const lower = w.toLowerCase();
    if (lower.length <= 1) return false;
    return !STOP_WORDS.has(lower);
  });

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const t of tokens) {
    const k = t.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      unique.push(t);
    }
  }

  return unique.slice(0, 8).join(' ') || cleaned.slice(0, 100);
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

function truncateExcerpt(text: string, maxChars = 700): string {
  const cleaned = cleanAbstractText(text);
  if (cleaned.length <= maxChars) return cleaned;
  const cut = cleaned.slice(0, maxChars);
  const lastPeriod = cut.lastIndexOf('. ');
  if (lastPeriod > maxChars * 0.55) {
    return cut.slice(0, lastPeriod + 1);
  }
  return `${cut.trimEnd()}…`;
}

async function fetchWithTimeout(fetcher: FetchLike, url: string): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    return await fetcher(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Parses Europe PMC JSON results into verified EvidenceSource entries (excludes preprints). */
export function parseEuropePmcResults(raw: unknown): Omit<EvidenceSource, 'index'>[] {
  if (!isRecord(raw) || !isRecord(raw.resultList) || !Array.isArray(raw.resultList.result)) {
    return [];
  }

  const out: Omit<EvidenceSource, 'index'>[] = [];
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
    seenIds.add(id);

    const authors = typeof item.authorString === 'string' && item.authorString.trim().length > 0
      ? item.authorString.trim().replace(/\.$/, '')
      : 'Peer-reviewed authors';

    let journal = '';
    if (isRecord(item.journalInfo) && isRecord(item.journalInfo.journal) && typeof item.journalInfo.journal.title === 'string') {
      journal = item.journalInfo.journal.title.trim();
    } else if (typeof item.journalTitle === 'string') {
      journal = item.journalTitle.trim();
    }
    if (!journal) journal = 'PubMed Indexed Journal';

    const year = typeof item.pubYear === 'string' && /^\d{4}$/.test(item.pubYear.trim())
      ? item.pubYear.trim()
      : 'n.d.';

    const pubTypes: string[] = [];
    if (isRecord(item.pubTypeList) && Array.isArray(item.pubTypeList.pubType)) {
      for (const pt of item.pubTypeList.pubType) {
        if (typeof pt === 'string') pubTypes.push(pt);
      }
    }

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
      abstractExcerpt: truncateExcerpt(abstractText, 800),
      isHighImpactJournal: isHighImpactJournal(journal),
    });
  }

  // Prefer guidelines / systematic reviews / high-impact journals first
  return out.sort((a, b) => {
    const scoreA =
      (a.evidenceBadge === 'Clinical Guideline' ? 3 : a.evidenceBadge === 'Systematic Review' ? 2 : 0) +
      (a.isHighImpactJournal ? 2 : 0);
    const scoreB =
      (b.evidenceBadge === 'Clinical Guideline' ? 3 : b.evidenceBadge === 'Systematic Review' ? 2 : 0) +
      (b.isHighImpactJournal ? 2 : 0);
    return scoreB - scoreA;
  });
}

/** Searches Europe PMC (covering all PubMed/MEDLINE peer-reviewed articles, excluding preprints). */
export async function searchEuropePmc(
  clinicalQuery: string,
  fetcher: FetchLike = fetch,
  limit = 5,
): Promise<Omit<EvidenceSource, 'index'>[]> {
  if (!clinicalQuery.trim()) return [];
  // Restrict to peer-reviewed MEDLINE/PubMed & PMC with abstracts (no preprints)
  const fullQuery = `(${clinicalQuery}) AND (SRC:MED OR SRC:PMC) AND HAS_ABSTRACT:Y`;
  const url =
    `https://www.ebi.ac.uk/europepmc/webservices/rest/search` +
    `?query=${encodeURIComponent(fullQuery)}&format=json&resultType=core&pageSize=${Math.min(limit + 3, 10)}&sort=RELEVANCE`;

  const res = await fetchWithTimeout(fetcher, url);
  if (!res.ok) {
    throw new Error(`Europe PMC returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as unknown;
  return parseEuropePmcResults(data).slice(0, limit);
}

/** Fallback search via NCBI PubMed E-utilities (esearch + esummary). */
export async function searchPubMedSummary(
  clinicalQuery: string,
  fetcher: FetchLike = fetch,
  limit = 4,
): Promise<Omit<EvidenceSource, 'index'>[]> {
  if (!clinicalQuery.trim()) return [];
  const searchUrl =
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi` +
    `?db=pubmed&retmode=json&retmax=${limit}&sort=relevance&term=${encodeURIComponent(clinicalQuery)}`;
  const searchRes = await fetchWithTimeout(fetcher, searchUrl);
  if (!searchRes.ok) throw new Error(`PubMed search returned HTTP ${searchRes.status}`);
  const searchJson = (await searchRes.json()) as unknown;
  if (!isRecord(searchJson) || !isRecord(searchJson.esearchresult) || !Array.isArray(searchJson.esearchresult.idlist)) {
    return [];
  }
  const pmids = searchJson.esearchresult.idlist.filter((id): id is string => typeof id === 'string' && /^\d+$/.test(id));
  if (pmids.length === 0) return [];

  const summaryUrl =
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi` +
    `?db=pubmed&retmode=json&id=${pmids.join(',')}`;
  const sumRes = await fetchWithTimeout(fetcher, summaryUrl);
  if (!sumRes.ok) throw new Error(`PubMed summary returned HTTP ${sumRes.status}`);
  const sumJson = (await sumRes.json()) as unknown;
  if (!isRecord(sumJson) || !isRecord(sumJson.result)) return [];

  const out: Omit<EvidenceSource, 'index'>[] = [];
  for (const pmid of pmids) {
    const rec = sumJson.result[pmid];
    if (!isRecord(rec)) continue;
    const title = typeof rec.title === 'string' ? cleanAbstractText(rec.title) : '';
    if (!title) continue;
    const journal = typeof rec.fulljournalname === 'string' && rec.fulljournalname.trim().length > 0
      ? rec.fulljournalname.trim()
      : typeof rec.source === 'string'
        ? rec.source.trim()
        : 'PubMed Indexed Journal';
    const pubdate = typeof rec.pubdate === 'string' ? rec.pubdate : '';
    const yearMatch = pubdate.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch?.[0] ?? 'n.d.';
    const authorNames = Array.isArray(rec.authors)
      ? rec.authors
          .map((a) => (isRecord(a) && typeof a.name === 'string' ? a.name : ''))
          .filter(Boolean)
          .slice(0, 4)
      : [];
    const authors = authorNames.length > 0 ? `${authorNames.join(', ')}${Array.isArray(rec.authors) && rec.authors.length > 4 ? ' et al.' : ''}` : 'Peer-reviewed authors';
    const pubTypes = Array.isArray(rec.pubtype) ? rec.pubtype.filter((p): p is string => typeof p === 'string') : [];

    out.push({
      id: `PMID:${pmid}`,
      sourceType: 'pubmed',
      title,
      authors,
      journal,
      year,
      pmid,
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      evidenceBadge: inferEvidenceBadge(pubTypes, title),
      abstractExcerpt: `${title} — Published in ${journal} (${year}). Open PubMed link for full abstract and clinical protocol details.`,
      isHighImpactJournal: isHighImpactJournal(journal),
    });
  }
  return out;
}

/** Searches CardioPulse's built-in + imported peer-reviewed case bank (100% offline verified fallback). */
export function searchLocalCaseBank(
  question: string,
  allCases: readonly ClinicalCase[],
  limit = 2,
): Omit<EvidenceSource, 'index'>[] {
  const query = buildClinicalSearchQuery(question).toLowerCase();
  if (!query) return [];
  const terms = query.split(' ').filter((t) => t.length >= 2);
  if (terms.length === 0) return [];

  const scored: { score: number; c: ClinicalCase }[] = [];
  for (const c of allCases) {
    const correctDx = c.differentials.find((d) => d.id === c.correctDiagnosisId)?.label ?? '';
    const titleHay = `${c.title} ${c.subtitle} ${correctDx} ${c.specialty} ${c.tags.join(' ')}`.toLowerCase();
    const bodyHay = `${c.explanation} ${c.keyPoints.join(' ')} ${c.pitfalls.join(' ')}`.toLowerCase();

    let score = 0;
    let matchedTerms = 0;
    for (const term of terms) {
      if (titleHay.includes(term)) {
        score += 4;
        matchedTerms += 1;
      } else if (bodyHay.includes(term)) {
        score += 1.5;
        matchedTerms += 1;
      }
    }
    // Require meaningful overlap so unrelated cases are never injected as sources
    const ratio = matchedTerms / terms.length;
    if (score >= 4 && (matchedTerms >= 2 || (terms.length === 1 && matchedTerms === 1) || ratio >= 0.5)) {
      scored.push({ score, c });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ c }) => {
    const dxLabel = c.differentials.find((d) => d.id === c.correctDiagnosisId)?.label ?? c.title;
    const keyBullets = c.keyPoints.slice(0, 3).join(' ');
    const excerpt = truncateExcerpt(`${c.explanation} Key clinical points: ${keyBullets}`, 800);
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

/**
 * Retrieves verified peer-reviewed clinical evidence from Europe PMC (PubMed/MEDLINE)
 * with PubMed E-utilities fallback plus relevant local verified case bank references.
 */
export async function retrieveVerifiedEvidence(
  question: string,
  allCases: readonly ClinicalCase[],
  fetcher: FetchLike = fetch,
): Promise<EvidenceRetrievalResult> {
  const queryUsed = buildClinicalSearchQuery(question);
  if (!queryUsed) {
    return { queryUsed: '', sources: [], onlineAttempted: false, onlineFailed: false };
  }

  let onlineSources: Omit<EvidenceSource, 'index'>[] = [];
  let onlineFailed = false;
  let onlineError: string | undefined;

  try {
    onlineSources = await searchEuropePmc(queryUsed, fetcher, 5);
    if (onlineSources.length === 0) {
      onlineSources = await searchPubMedSummary(queryUsed, fetcher, 4);
    }
  } catch (err) {
    // Try PubMed E-utilities if Europe PMC failed
    try {
      onlineSources = await searchPubMedSummary(queryUsed, fetcher, 4);
    } catch (err2) {
      onlineFailed = true;
      const msg = err2 instanceof Error ? err2.message : err instanceof Error ? err.message : 'Network error';
      onlineError = msg.toLowerCase().includes('abort')
        ? 'Medical literature search timed out.'
        : 'Could not reach PubMed / Europe PMC (offline or connection unavailable).';
    }
  }

  const localMatches = searchLocalCaseBank(question, allCases, onlineSources.length === 0 ? 3 : 1);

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
  return text.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (full, inner: string) => {
    const valid = inner
      .split(',')
      .map((p) => Number(p.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= maxIndex);
    if (valid.length === 0) return '';
    return valid.map((n) => `[${n}]`).join('');
  });
}

function pickKeySentence(excerpt: string, queryTerms: string[]): string {
  const sentences = excerpt
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);
  if (sentences.length === 0) return excerpt.slice(0, 260);

  let best = sentences[0]!;
  let bestScore = -1;
  for (const s of sentences) {
    const lower = s.toLowerCase();
    let score = 0;
    for (const t of queryTerms) {
      if (lower.includes(t)) score += 2;
    }
    if (/\b(recommend|first-line|treatment|manage|indicat|diagnos|threshold|mg|mmol|mortality|benefit|guideline|conclu)/i.test(s)) {
      score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best.length > 320 ? `${best.slice(0, 317)}…` : best;
}

/**
 * Formats a Vera-style structured clinical answer purely from verified retrieved sources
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

  const terms = buildClinicalSearchQuery(question).toLowerCase().split(' ').filter((t) => t.length >= 2);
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
