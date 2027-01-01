import type { ClinicalCase } from '@/types/case';
import type { AiChatSettings, AiProvider, ChatMessage, EvidenceSource } from '@/types/chat';
import {
  buildVerifiedEvidenceAnswer,
  extractCitedIndices,
  retrieveVerifiedEvidence,
  sanitizeCitations,
} from '@/engine/medicalEvidence';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const LLM_TIMEOUT_MS = 28_000;

export interface ProviderMeta {
  id: AiProvider;
  label: string;
  shortLabel: string;
  defaultModel: string;
  requiresKey: boolean;
  keyHint: string;
  endpointUrl?: string;
}

export const AI_PROVIDERS: readonly ProviderMeta[] = [
  {
    id: 'evidence_only',
    label: 'Verified Evidence Mode (No API Key)',
    shortLabel: 'Evidence Mode',
    defaultModel: 'pubmed-europepmc',
    requiresKey: false,
    keyHint: 'Searches live PubMed / Europe PMC peer-reviewed papers directly with zero API key.',
  },
  {
    id: 'gemini',
    label: 'Google Gemini (Free Tier / BYOK)',
    shortLabel: 'Gemini RAG',
    defaultModel: 'gemini-2.5-flash',
    requiresKey: true,
    keyHint: 'Get a free API key at aistudio.google.com/apikey. Stored only on this device.',
  },
  {
    id: 'groq',
    label: 'Groq (Fast Llama 3.3 / Free Tier)',
    shortLabel: 'Groq RAG',
    defaultModel: 'llama-3.3-70b-versatile',
    requiresKey: true,
    keyHint: 'Get a free key at console.groq.com. Stored only on this device.',
    endpointUrl: 'https://api.groq.com/openai/v1/chat/completions',
  },
  {
    id: 'openai',
    label: 'OpenAI (GPT-4o Mini / GPT-4o)',
    shortLabel: 'OpenAI RAG',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
    keyHint: 'Get an API key at platform.openai.com. Stored only on this device.',
    endpointUrl: 'https://api.openai.com/v1/chat/completions',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Multi-Model)',
    shortLabel: 'OpenRouter RAG',
    defaultModel: 'google/gemini-2.5-flash',
    requiresKey: true,
    keyHint: 'Get an API key at openrouter.ai/keys. Stored only on this device.',
    endpointUrl: 'https://openrouter.ai/api/v1/chat/completions',
  },
  {
    id: 'custom',
    label: 'Custom OpenAI-Compatible Endpoint',
    shortLabel: 'Custom RAG',
    defaultModel: 'gpt-4o-mini',
    requiresKey: false,
    keyHint: 'Enter your own /v1/chat/completions endpoint URL (e.g. Cloudflare Worker or self-hosted proxy).',
  },
] as const;

export const DEFAULT_AI_CHAT_SETTINGS: AiChatSettings = {
  provider: 'evidence_only',
  apiKey: '',
  model: '',
  customEndpoint: '',
};

export function getProviderMeta(provider: AiProvider): ProviderMeta {
  return AI_PROVIDERS.find((p) => p.id === provider) ?? AI_PROVIDERS[0]!;
}

export function resolveModelName(settings: AiChatSettings): string {
  const custom = settings.model.trim();
  if (custom.length > 0) return custom;
  return getProviderMeta(settings.provider).defaultModel;
}

export function formatEvidenceContext(sources: readonly EvidenceSource[]): string {
  return sources
    .map(
      (s) =>
        `[${s.index}] ${s.title}\n` +
        `Journal: ${s.journal} (${s.year}) | Type: ${s.evidenceBadge} | ID: ${s.id}\n` +
        `Authors: ${s.authors}\n` +
        `Verified Abstract / Excerpt: ${s.abstractExcerpt}`,
    )
    .join('\n\n---\n\n');
}

export const STRICT_VERIFIED_SYSTEM_PROMPT = `You are CardioPulse Clinical Consult, a point-of-care medical AI assistant modeled on Vera Health.

STRICT VERIFIED-SOURCE RULES (NON-NEGOTIABLE):
1. Answer ONLY using facts explicitly supported by the numbered peer-reviewed sources provided in the Evidence Context.
2. Every clinical claim, diagnostic threshold, drug recommendation, or numerical value MUST include an inline numeric citation like [1] or [1][2] referring to the exact numbered source(s).
3. NEVER invent citations, study names, statistics, or drug doses that do not appear in the provided sources. Never cite a number higher than the provided source count.
4. If the provided sources only partially cover the question (for example, missing an exact drug dose or sub-population), explicitly state what the retrieved sources do not specify instead of guessing from memory.
5. Format your response cleanly for fast bedside reading:
   - Start with **Bottom Line** (1–2 crisp sentences with citations).
   - Follow with short structured sections using bold headers (**Workup & Diagnosis**, **Management**, **Key Cautions** — include only sections supported by the sources) and concise bullet points ("- ...").
   - Keep tone objective, precise, and clinician-grade.`;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

async function postJsonWithTimeout(
  fetcher: FetchLike,
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), LLM_TIMEOUT_MS) : null;
  try {
    return await fetcher(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function buildConversationContext(history: readonly ChatMessage[]): string {
  const recent = history.slice(-4);
  if (recent.length === 0) return '';
  return recent
    .map((m) => `${m.role === 'user' ? 'Clinician' : 'Assistant'}: ${m.content.slice(0, 400)}`)
    .join('\n');
}

async function callGeminiSynthesis(
  question: string,
  sources: readonly EvidenceSource[],
  history: readonly ChatMessage[],
  settings: AiChatSettings,
  fetcher: FetchLike,
): Promise<string> {
  const model = resolveModelName(settings);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

  const prior = buildConversationContext(history);
  const userPrompt =
    (prior ? `Recent conversation context:\n${prior}\n\n` : '') +
    `VERIFIED EVIDENCE CONTEXT (${sources.length} peer-reviewed sources):\n\n` +
    `${formatEvidenceContext(sources)}\n\n` +
    `CLINICAL QUESTION:\n${question}\n\n` +
    `Respond strictly using ONLY the numbered sources [1]..[${sources.length}] above.`;

  const res = await postJsonWithTimeout(fetcher, url, {}, {
    systemInstruction: {
      parts: [{ text: STRICT_VERIFIED_SYSTEM_PROMPT }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.15,
      maxOutputTokens: 1200,
    },
  });

  if (!res.ok) {
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      throw new Error('Gemini rejected the API key or model name. Verify your key in AI Settings.');
    }
    if (res.status === 429) {
      throw new Error('Gemini rate limit reached. Wait a moment or switch to Verified Evidence Mode.');
    }
    throw new Error(`Gemini API returned HTTP ${res.status}.`);
  }

  const data = (await res.json()) as unknown;
  if (!isRecord(data) || !Array.isArray(data.candidates)) {
    throw new Error('Unexpected response from Gemini API.');
  }
  const first = data.candidates[0];
  if (!isRecord(first) || !isRecord(first.content) || !Array.isArray(first.content.parts)) {
    throw new Error('Gemini returned an empty clinical response.');
  }
  const text = first.content.parts
    .map((p) => (isRecord(p) && typeof p.text === 'string' ? p.text : ''))
    .join('')
    .trim();
  if (!text) throw new Error('Gemini returned an empty clinical response.');
  return text;
}

async function callOpenAiCompatibleSynthesis(
  question: string,
  sources: readonly EvidenceSource[],
  history: readonly ChatMessage[],
  settings: AiChatSettings,
  fetcher: FetchLike,
): Promise<string> {
  const meta = getProviderMeta(settings.provider);
  const endpoint = settings.provider === 'custom' ? settings.customEndpoint.trim() : (meta.endpointUrl ?? '');
  if (!endpoint || !/^https?:\/\//i.test(endpoint)) {
    throw new Error('Missing valid HTTPS endpoint URL in AI Settings.');
  }

  const model = resolveModelName(settings);
  const prior = buildConversationContext(history);
  const userPrompt =
    (prior ? `Recent conversation context:\n${prior}\n\n` : '') +
    `VERIFIED EVIDENCE CONTEXT (${sources.length} peer-reviewed sources):\n\n` +
    `${formatEvidenceContext(sources)}\n\n` +
    `CLINICAL QUESTION:\n${question}\n\n` +
    `Respond strictly using ONLY the numbered sources [1]..[${sources.length}] above.`;

  const headers: Record<string, string> = {};
  if (settings.apiKey.trim().length > 0) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }
  if (settings.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://github.com/augustcoding/cardiopulse';
    headers['X-Title'] = 'CardioPulse Clinical Consult';
  }

  const res = await postJsonWithTimeout(fetcher, endpoint, headers, {
    model,
    temperature: 0.15,
    max_tokens: 1200,
    messages: [
      { role: 'system', content: STRICT_VERIFIED_SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(`${meta.shortLabel} rejected the API key. Check your key in AI Settings.`);
    }
    if (res.status === 429) {
      throw new Error(`${meta.shortLabel} rate limit reached. Try again shortly.`);
    }
    throw new Error(`${meta.shortLabel} returned HTTP ${res.status}.`);
  }

  const data = (await res.json()) as unknown;
  if (!isRecord(data) || !Array.isArray(data.choices)) {
    throw new Error(`Unexpected response from ${meta.shortLabel}.`);
  }
  const choice = data.choices[0];
  if (!isRecord(choice) || !isRecord(choice.message) || typeof choice.message.content !== 'string') {
    throw new Error(`${meta.shortLabel} returned an empty response.`);
  }
  const text = choice.message.content.trim();
  if (!text) throw new Error(`${meta.shortLabel} returned an empty response.`);
  return text;
}

export interface AskMedicalAssistantParams {
  question: string;
  history: readonly ChatMessage[];
  allCases: readonly ClinicalCase[];
  settings: AiChatSettings;
  onStatus?: (status: string) => void;
  fetcher?: FetchLike;
}

/**
 * End-to-end Vera Health–style verified clinical consult pipeline:
 * 1. Retrieves verified peer-reviewed literature (Europe PMC / PubMed) + verified local case bank.
 * 2. Refuses to hallucinate if 0 verified sources exist.
 * 3. Synthesizes strictly cited clinical answers via configured BYOK LLM (or zero-key Verified Evidence Mode).
 * 4. Strips any out-of-range citations and verifies grounded source links.
 */
export async function askMedicalAssistant({
  question,
  history,
  allCases,
  settings,
  onStatus,
  fetcher = fetch,
}: AskMedicalAssistantParams): Promise<ChatMessage> {
  const id = `msg-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  const createdAt = new Date().toISOString();

  onStatus?.('Searching PubMed & Europe PMC…');
  const lastUserTurn = [...history].reverse().find((m) => m.role === 'user')?.content;
  const retrieval = await retrieveVerifiedEvidence(question, allCases, fetcher, lastUserTurn);
  const sources = retrieval.sources;

  if (sources.length === 0) {
    return {
      id,
      role: 'assistant',
      createdAt,
      mode: 'no_evidence',
      providerLabel: 'Verified Source Guard',
      sources: [],
      citedIndices: [],
      searchQueryUsed: retrieval.queryUsed,
      verificationNote: retrieval.onlineFailed
        ? retrieval.onlineError ?? 'Offline — no matching local verified guidelines found.'
        : '0 peer-reviewed sources matched — refused to generate unverified claims.',
      content: buildVerifiedEvidenceAnswer(question, [], retrieval.onlineError),
    };
  }

  const onlineCount = sources.filter((s) => s.sourceType !== 'guideline_bank').length;
  const bankCount = sources.length - onlineCount;
  const sourceSummary =
    onlineCount > 0 && bankCount > 0
      ? `${onlineCount} PubMed/Europe PMC + ${bankCount} verified guideline ${bankCount === 1 ? 'entry' : 'entries'}`
      : onlineCount > 0
        ? `${onlineCount} peer-reviewed PubMed / Europe PMC ${onlineCount === 1 ? 'source' : 'sources'}`
        : `${bankCount} offline verified case-bank ${bankCount === 1 ? 'source' : 'sources'}`;

  const meta = getProviderMeta(settings.provider);
  const hasUsableLlm =
    settings.provider !== 'evidence_only' &&
    (settings.provider === 'custom'
      ? settings.customEndpoint.trim().length > 0
      : settings.apiKey.trim().length > 0);

  if (hasUsableLlm) {
    onStatus?.(`Synthesizing cited answer with ${meta.shortLabel}…`);
    try {
      const rawAnswer =
        settings.provider === 'gemini'
          ? await callGeminiSynthesis(question, sources, history, settings, fetcher)
          : await callOpenAiCompatibleSynthesis(question, sources, history, settings, fetcher);

      const sanitized = sanitizeCitations(rawAnswer, sources.length);
      const citedIndices = extractCitedIndices(sanitized, sources.length);

      return {
        id,
        role: 'assistant',
        createdAt,
        mode: 'rag_llm',
        providerLabel: `${meta.shortLabel} · ${resolveModelName(settings)}`,
        sources,
        citedIndices,
        searchQueryUsed: retrieval.queryUsed,
        verificationNote:
          citedIndices.length > 0
            ? `Grounded in ${sourceSummary} (${citedIndices.length} cited)`
            : `Retrieved ${sourceSummary} — review source cards below`,
        content: sanitized,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'AI synthesis failed.';
      const fallbackContent = buildVerifiedEvidenceAnswer(
        question,
        sources,
        `${errMsg} Showing verified peer-reviewed excerpts directly instead.`,
      );
      return {
        id,
        role: 'assistant',
        createdAt,
        mode: 'verified_evidence',
        providerLabel: 'PubMed & Europe PMC Evidence Mode (Fallback)',
        sources,
        citedIndices: extractCitedIndices(fallbackContent, sources.length),
        searchQueryUsed: retrieval.queryUsed,
        verificationNote: `AI synthesis unavailable (${errMsg}) · ${sourceSummary} verified`,
        content: fallbackContent,
      };
    }
  }

  // Zero-key Verified Evidence Mode (or offline bank fallback)
  const offlineNote = retrieval.onlineFailed
    ? `${retrieval.onlineError ?? 'Offline.'} Showing verified CardioPulse guideline bank references.`
    : undefined;
  const content = buildVerifiedEvidenceAnswer(question, sources, offlineNote);

  return {
    id,
    role: 'assistant',
    createdAt,
    mode: onlineCount > 0 ? 'verified_evidence' : 'offline_bank',
    providerLabel: onlineCount > 0 ? 'PubMed & Europe PMC · Evidence Mode' : 'Offline Verified Guideline Bank',
    sources,
    citedIndices: extractCitedIndices(content, sources.length),
    searchQueryUsed: retrieval.queryUsed,
    verificationNote: `Strictly grounded in ${sourceSummary}`,
    content,
  };
}
