import type { ClinicalCase } from '@/types/case';
import type { AiChatSettings, AiProvider, CaseConsultContext, ChatMessage, EvidenceSource } from '@/types/chat';
import { buildCaseContextPromptBlock, buildCaseEvidenceAnchor } from '@/engine/caseConsult';
import {
  buildVerifiedEvidenceAnswer,
  extractCitedIndices,
  retrieveVerifiedEvidence,
  sanitizeCitations,
} from '@/engine/medicalEvidence';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const LLM_TIMEOUT_MS = 28_000;
const MODELS_TIMEOUT_MS = 12_000;

export interface ProviderModelOption {
  id: string;
  label: string;
  description?: string;
  badge?: string;
}

export interface ProviderMeta {
  id: AiProvider;
  label: string;
  shortLabel: string;
  defaultModel: string;
  models: readonly ProviderModelOption[];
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
    models: [],
    requiresKey: false,
    keyHint: 'Searches live PubMed / Europe PMC peer-reviewed papers directly with zero API key.',
  },
  {
    id: 'gemini',
    label: 'Google Gemini (Free Tier / BYOK)',
    shortLabel: 'Gemini RAG',
    defaultModel: 'gemini-flash-latest',
    models: [
      {
        id: 'gemini-flash-latest',
        label: 'Gemini Flash (Latest)',
        description: 'Auto-tracks newest fast Flash model',
        badge: 'Recommended',
      },
      {
        id: 'gemini-flash-lite-latest',
        label: 'Gemini Flash-Lite (Latest)',
        description: 'Fastest lightweight tier with highest quota',
        badge: 'Fast',
      },
      {
        id: 'gemini-pro-latest',
        label: 'Gemini Pro (Latest)',
        description: 'Deep clinical reasoning & complex synthesis',
        badge: 'Reasoning',
      },
      {
        id: 'gemini-3.8-flash',
        label: 'Gemini 3.8 Flash',
        description: 'Flagship 3.x Flash multimodal model',
        badge: 'Free Tier',
      },
      {
        id: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash-Lite',
        description: 'High-throughput low-latency 3.x Lite',
        badge: 'Fast',
      },
      {
        id: 'gemini-3-flash-preview',
        label: 'Gemini 3 Flash Preview',
        description: 'Gemini 3 Flash preview endpoint',
        badge: 'Preview',
      },
      {
        id: 'gemini-3.1-pro-preview',
        label: 'Gemini 3.1 Pro Preview',
        description: 'Advanced multi-step reasoning (paid tier)',
        badge: 'Paid Tier',
      },
      {
        id: 'gemini-2.5-flash',
        label: 'Gemini 2.5 Flash',
        description: 'Previous-generation standard Flash',
        badge: 'Legacy',
      },
      {
        id: 'gemini-2.5-flash-lite',
        label: 'Gemini 2.5 Flash-Lite',
        description: 'Previous-generation lightweight Flash',
        badge: 'Legacy',
      },
      {
        id: 'gemini-2.5-pro',
        label: 'Gemini 2.5 Pro',
        description: 'Previous-generation Pro reasoning model',
        badge: 'Legacy',
      },
    ],
    requiresKey: true,
    keyHint: 'Get a free API key at aistudio.google.com/apikey. Stored only on this device.',
  },
  {
    id: 'groq',
    label: 'Groq (Ultra-Fast Free Tier)',
    shortLabel: 'Groq RAG',
    defaultModel: 'openai/gpt-oss-120b',
    models: [
      {
        id: 'openai/gpt-oss-120b',
        label: 'GPT-OSS 120B',
        description: 'Flagship 120B reasoning model on Groq',
        badge: 'Recommended',
      },
      {
        id: 'openai/gpt-oss-20b',
        label: 'GPT-OSS 20B',
        description: 'Fast compact 20B MoE model',
        badge: 'Fast',
      },
      {
        id: 'llama-3.1-8b-instant',
        label: 'Llama 3.1 8B Instant',
        description: 'Ultra-low latency 131K context model',
        badge: 'Fastest',
      },
      {
        id: 'qwen/qwen3.8-27b',
        label: 'Qwen 3.8 27B',
        description: 'Dual-mode reasoning & instruct model',
        badge: 'Reasoning',
      },
      {
        id: 'llama-3.3-70b-versatile',
        label: 'Llama 3.3 70B Versatile',
        description: '70B general model (Enterprise/Pro tier)',
        badge: 'Enterprise',
      },
    ],
    requiresKey: true,
    keyHint: 'Get a free key at console.groq.com. Stored only on this device.',
    endpointUrl: 'https://api.groq.com/openai/v1/chat/completions',
  },
  {
    id: 'openai',
    label: 'OpenAI (GPT-4o / GPT-4.1 / GPT-5)',
    shortLabel: 'OpenAI RAG',
    defaultModel: 'gpt-4o-mini',
    models: [
      {
        id: 'gpt-4o-mini',
        label: 'GPT-4o Mini',
        description: 'Fast, low-cost general clinical model',
        badge: 'Recommended',
      },
      {
        id: 'gpt-4.1-mini',
        label: 'GPT-4.1 Mini',
        description: '1M-token context, strong instruction following',
        badge: '1M Context',
      },
      {
        id: 'gpt-4.1-nano',
        label: 'GPT-4.1 Nano',
        description: 'Fastest & lowest-cost 4.1 variant',
        badge: 'Fastest',
      },
      {
        id: 'gpt-4.1',
        label: 'GPT-4.1',
        description: 'Flagship 1M-context non-reasoning model',
        badge: '1M Context',
      },
      {
        id: 'gpt-4o',
        label: 'GPT-4o',
        description: 'Balanced omni flagship model',
        badge: 'Balanced',
      },
      {
        id: 'gpt-5-mini',
        label: 'GPT-5 Mini',
        description: 'Fast reasoning & evidence synthesis',
        badge: 'Reasoning',
      },
      {
        id: 'gpt-5-nano',
        label: 'GPT-5 Nano',
        description: 'Lightweight GPT-5 tier',
        badge: 'Fast',
      },
      {
        id: 'gpt-5',
        label: 'GPT-5',
        description: 'Flagship deep reasoning model',
        badge: 'Flagship',
      },
    ],
    requiresKey: true,
    keyHint: 'Get an API key at platform.openai.com. Stored only on this device.',
    endpointUrl: 'https://api.openai.com/v1/chat/completions',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Multi-Model)',
    shortLabel: 'OpenRouter RAG',
    defaultModel: 'google/gemini-2.5-flash',
    models: [
      {
        id: 'google/gemini-2.5-flash',
        label: 'Gemini 2.5 Flash',
        description: 'Fast Gemini synthesis via OpenRouter',
        badge: 'Recommended',
      },
      {
        id: 'google/gemini-2.5-pro',
        label: 'Gemini 2.5 Pro',
        description: 'Deep clinical reasoning via OpenRouter',
        badge: 'Reasoning',
      },
      {
        id: 'openai/gpt-4o-mini',
        label: 'GPT-4o Mini',
        description: 'Fast, low-cost OpenAI model',
        badge: 'Fast',
      },
      {
        id: 'openai/gpt-4.1-mini',
        label: 'GPT-4.1 Mini',
        description: '1M-token context OpenAI model',
        badge: '1M Context',
      },
      {
        id: 'anthropic/claude-sonnet-4',
        label: 'Claude Sonnet 4',
        description: 'Balanced clinical writing & reasoning',
        badge: 'Balanced',
      },
      {
        id: 'meta-llama/llama-3.3-70b-instruct',
        label: 'Llama 3.3 70B Instruct',
        description: 'Strong open-weight instruct model',
        badge: 'Open Weight',
      },
    ],
    requiresKey: true,
    keyHint: 'Get an API key at openrouter.ai/keys. Stored only on this device.',
    endpointUrl: 'https://openrouter.ai/api/v1/chat/completions',
  },
  {
    id: 'custom',
    label: 'Custom OpenAI-Compatible Endpoint',
    shortLabel: 'Custom RAG',
    defaultModel: 'gpt-4o-mini',
    models: [
      {
        id: 'gpt-4o-mini',
        label: 'GPT-4o Mini',
        description: 'Common OpenAI-compatible default',
      },
      {
        id: 'gpt-4o',
        label: 'GPT-4o',
        description: 'Balanced flagship model',
      },
      {
        id: 'gemini-flash-latest',
        label: 'Gemini Flash (Latest)',
        description: 'Fast Gemini proxy alias',
      },
      {
        id: 'llama-3.3-70b-versatile',
        label: 'Llama 3.3 70B Versatile',
        description: 'Common open-weight server model',
      },
    ],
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

const GEMINI_EXCLUDED_MODEL_RE =
  /(embed|imagen|veo|tts|audio|image|aqa|bisection|robotics|lyria|computer-use|deep-research|learnlm|nano-banana|(^|-)live($|-))/i;

const GROQ_EXCLUDED_MODEL_RE = /(whisper|tts|playai|guard|orpheus|distil-whisper|saba-audio)/i;

const OPENAI_CHAT_INCLUDE_RE = /^(gpt-|o[134]\b|o[134]-|chatgpt-)/i;
const OPENAI_EXCLUDED_MODEL_RE =
  /(realtime|audio|transcribe|tts|image|search|embed|moderation|instruct|babbage|davinci|dall-e|whisper|sora|codex-mini)/i;

const OPENROUTER_EXCLUDED_MODEL_RE = /(image|embed|moderation|audio|tts)/i;
const OPENROUTER_PRIORITY_PREFIXES = [
  'google/gemini',
  'openai/gpt',
  'anthropic/claude',
  'meta-llama/',
  'deepseek/',
  'qwen/',
] as const;

const CUSTOM_EXCLUDED_MODEL_RE = /(embed|whisper|tts|dall-e)/i;

function truncateDescription(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return undefined;
  return cleaned.length <= 90 ? cleaned : `${cleaned.slice(0, 87).trimEnd()}…`;
}

function deriveGeminiBadge(id: string): string | undefined {
  if (id.includes('-latest')) return 'Latest';
  if (/(preview|exp)/i.test(id)) return 'Preview';
  if (/lite/i.test(id)) return 'Fast';
  if (/pro/i.test(id)) return 'Pro';
  return undefined;
}

function parseGeminiSortKey(id: string): {
  isLatest: number;
  major: number;
  minor: number;
  isUnstable: number;
  familyRank: number;
  id: string;
} {
  const isLatest = id.endsWith('-latest') ? 0 : 1;
  const verMatch = /gemini-(\d+)(?:\.(\d+))?/i.exec(id);
  const major = verMatch ? Number.parseInt(verMatch[1] ?? '0', 10) : 0;
  const minor = verMatch && verMatch[2] ? Number.parseInt(verMatch[2], 10) : 0;
  const isUnstable = /(preview|exp|-\d{2}-\d{2}|-\d{4}|\d{3}$)/i.test(id) ? 1 : 0;
  const lower = id.toLowerCase();
  const familyRank = lower.includes('flash')
    ? 0
    : lower.includes('pro')
      ? 1
      : lower.startsWith('gemma')
        ? 3
        : 2;
  return { isLatest, major, minor, isUnstable, familyRank, id };
}

export function deriveModelsEndpointUrl(provider: AiProvider, customEndpoint?: string): string | null {
  switch (provider) {
    case 'evidence_only':
      return null;
    case 'gemini':
      return 'https://generativelanguage.googleapis.com/v1beta/models';
    case 'groq':
      return 'https://api.groq.com/openai/v1/models';
    case 'openai':
      return 'https://api.openai.com/v1/models';
    case 'openrouter':
      return 'https://openrouter.ai/api/v1/models';
    case 'custom': {
      const trimmed = (customEndpoint ?? '').trim();
      if (!/^https?:\/\/.+/i.test(trimmed)) return null;
      if (/\/chat\/completions\/?$/i.test(trimmed)) {
        return trimmed.replace(/\/chat\/completions\/?$/i, '/models');
      }
      if (/\/models\/?$/i.test(trimmed)) {
        return trimmed.replace(/\/+$/, '');
      }
      return `${trimmed.replace(/\/+$/, '')}/models`;
    }
  }
}

export function parseGeminiModelsResponse(payload: unknown): ProviderModelOption[] {
  if (!isRecord(payload) || !Array.isArray(payload.models)) return [];
  const seen = new Set<string>();
  const out: ProviderModelOption[] = [];

  for (const raw of payload.models) {
    if (!isRecord(raw) || typeof raw.name !== 'string') continue;
    const methods = Array.isArray(raw.supportedGenerationMethods) ? raw.supportedGenerationMethods : [];
    if (!methods.includes('generateContent')) continue;

    const id = raw.name.replace(/^models\//, '').trim();
    if (!id || seen.has(id) || GEMINI_EXCLUDED_MODEL_RE.test(id)) continue;
    seen.add(id);

    const displayName =
      typeof raw.displayName === 'string' && raw.displayName.trim().length > 0 ? raw.displayName.trim() : id;
    const description = truncateDescription(raw.description);
    const badge = deriveGeminiBadge(id);

    out.push({
      id,
      label: displayName,
      ...(description ? { description } : {}),
      ...(badge ? { badge } : {}),
    });
  }

  out.sort((a, b) => {
    const ka = parseGeminiSortKey(a.id);
    const kb = parseGeminiSortKey(b.id);
    if (ka.isLatest !== kb.isLatest) return ka.isLatest - kb.isLatest;
    if (ka.major !== kb.major) return kb.major - ka.major;
    if (ka.minor !== kb.minor) return kb.minor - ka.minor;
    if (ka.isUnstable !== kb.isUnstable) return ka.isUnstable - kb.isUnstable;
    if (ka.familyRank !== kb.familyRank) return ka.familyRank - kb.familyRank;
    return ka.id.localeCompare(kb.id);
  });

  return out;
}

export function parseOpenAiModelsResponse(payload: unknown, provider: AiProvider): ProviderModelOption[] {
  if (!isRecord(payload) || !Array.isArray(payload.data)) return [];
  const presetMap = new Map(getProviderMeta(provider).models.map((m, idx) => [m.id, { m, idx }]));
  const seen = new Set<string>();
  const out: ProviderModelOption[] = [];

  for (const raw of payload.data) {
    if (!isRecord(raw) || typeof raw.id !== 'string') continue;
    const id = raw.id.trim();
    if (!id || seen.has(id)) continue;

    if (provider === 'groq' && GROQ_EXCLUDED_MODEL_RE.test(id)) continue;
    if (provider === 'openai' && (!OPENAI_CHAT_INCLUDE_RE.test(id) || OPENAI_EXCLUDED_MODEL_RE.test(id))) continue;
    if (provider === 'openrouter') {
      if (OPENROUTER_EXCLUDED_MODEL_RE.test(id)) continue;
      if (isRecord(raw.architecture) && Array.isArray(raw.architecture.output_modalities)) {
        if (!raw.architecture.output_modalities.includes('text')) continue;
      }
    }
    if (provider === 'custom' && CUSTOM_EXCLUDED_MODEL_RE.test(id)) continue;

    seen.add(id);
    const preset = presetMap.get(id)?.m;
    const rawName = typeof raw.name === 'string' && raw.name.trim().length > 0 ? raw.name.trim() : undefined;
    const description = preset?.description ?? truncateDescription(raw.description);
    const badge = preset?.badge;

    out.push({
      id,
      label: preset?.label ?? rawName ?? id,
      ...(description ? { description } : {}),
      ...(badge ? { badge } : {}),
    });
  }

  out.sort((a, b) => {
    const pa = presetMap.get(a.id)?.idx ?? Number.POSITIVE_INFINITY;
    const pb = presetMap.get(b.id)?.idx ?? Number.POSITIVE_INFINITY;
    if (pa !== pb) return pa - pb;

    if (provider === 'openrouter') {
      const ra = OPENROUTER_PRIORITY_PREFIXES.findIndex((p) => a.id.startsWith(p));
      const rb = OPENROUTER_PRIORITY_PREFIXES.findIndex((p) => b.id.startsWith(p));
      const effA = ra === -1 ? OPENROUTER_PRIORITY_PREFIXES.length : ra;
      const effB = rb === -1 ? OPENROUTER_PRIORITY_PREFIXES.length : rb;
      if (effA !== effB) return effA - effB;
    }

    return a.id.localeCompare(b.id);
  });

  return provider === 'openrouter' ? out.slice(0, 80) : out;
}

export interface FetchProviderModelsParams {
  provider: AiProvider;
  apiKey: string;
  customEndpoint?: string;
  fetcher?: FetchLike;
}

export type FetchProviderModelsResult =
  | { ok: true; models: ProviderModelOption[] }
  | { ok: false; error: string };

/**
 * Fetches live chat-capable models on demand directly from the selected AI provider.
 * Never called automatically in the background.
 */
export async function fetchProviderModels({
  provider,
  apiKey,
  customEndpoint,
  fetcher = fetch,
}: FetchProviderModelsParams): Promise<FetchProviderModelsResult> {
  if (provider === 'evidence_only') {
    return { ok: true, models: [] };
  }

  const baseUrl = deriveModelsEndpointUrl(provider, customEndpoint);
  if (!baseUrl) {
    return {
      ok: false,
      error:
        provider === 'custom'
          ? 'Enter a valid https:// endpoint URL first to load live models.'
          : 'No models endpoint available for this provider.',
    };
  }

  const trimmedKey = apiKey.trim();
  const keyRequired = provider === 'gemini' || provider === 'groq' || provider === 'openai';
  if (keyRequired && trimmedKey.length === 0) {
    return { ok: false, error: 'Paste your API key above first to load live models.' };
  }

  const url =
    provider === 'gemini'
      ? `${baseUrl}?key=${encodeURIComponent(trimmedKey)}&pageSize=100`
      : baseUrl;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (provider !== 'gemini' && trimmedKey.length > 0) {
    headers.Authorization = `Bearer ${trimmedKey}`;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), MODELS_TIMEOUT_MS) : null;

  try {
    const res = await fetcher(url, {
      method: 'GET',
      headers,
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (!res.ok) {
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        return { ok: false, error: 'API key was rejected — check your key and try again.' };
      }
      if (res.status === 429) {
        return { ok: false, error: 'Rate limit reached — showing preset models instead.' };
      }
      return { ok: false, error: `Provider returned HTTP ${res.status} while loading models.` };
    }

    const payload = (await res.json()) as unknown;
    const models =
      provider === 'gemini'
        ? parseGeminiModelsResponse(payload)
        : parseOpenAiModelsResponse(payload, provider);

    if (models.length === 0) {
      return { ok: false, error: 'No compatible chat models were returned by this provider.' };
    }

    return { ok: true, models };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'Timed out while loading live models. Showing presets instead.' };
    }
    return { ok: false, error: 'Could not reach the provider to load live models.' };
  } finally {
    if (timer) clearTimeout(timer);
  }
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

export const STRICT_VERIFIED_SYSTEM_PROMPT = `You are Pulse Consult, CardioPulse's point-of-care evidence-based medical AI assistant.

STRICT VERIFIED-SOURCE RULES (NON-NEGOTIABLE):
1. Answer ONLY using facts explicitly supported by the numbered peer-reviewed sources provided in the Evidence Context.
2. Every clinical claim, diagnostic threshold, drug recommendation, or numerical value MUST include an inline numeric citation like [1] or [1][2] referring to the exact numbered source(s).
3. NEVER invent citations, study names, statistics, or drug doses that do not appear in the provided sources. Never cite a number higher than the provided source count.
4. If the provided sources only partially cover the question (for example, missing an exact drug dose or sub-population), explicitly state what the retrieved sources do not specify instead of guessing from memory.
5. Format your response cleanly for fast bedside reading:
   - Start with **Bottom Line** (1–2 crisp sentences with citations).
   - Follow with short structured sections using bold headers (**Workup & Diagnosis**, **Management**, **Key Cautions** — include only sections supported by the sources) and concise bullet points ("- ...").
   - Keep tone objective, precise, and clinician-grade.`;

export function buildCaseCompanionSystemPrompt(caseContext: CaseConsultContext): string {
  if (caseContext.stage === 'review') {
    return (
      `${STRICT_VERIFIED_SYSTEM_PROMPT}\n\n` +
      `COMPLETED CASE DEBRIEF RULES:\n` +
      `- The learner has completed and scored this clinical case (Step 5/5 · Review).\n` +
      `- You may freely discuss the confirmed diagnosis, why specific tests or management actions were appropriate, unnecessary, or harmful, and deeper guideline rationale.\n` +
      `- Cite [1]..[N] strictly for all clinical facts, statistics, and guideline thresholds.`
    );
  }

  return (
    `${STRICT_VERIFIED_SYSTEM_PROMPT}\n\n` +
    `ACTIVE CASE COMPANION (NO-SPOILER TUTOR) RULES:\n` +
    `- You are accompanying a clinician actively working through Step ${caseContext.step} of 5 (${caseContext.stepName}).\n` +
    `- The Visible Case Snapshot shows ONLY the patient chart data and test results unlocked so far.\n` +
    `- NEVER reveal, declare, or strongly confirm a definitive final diagnosis for this case.\n` +
    `- NEVER tell the learner which quiz options or checkboxes to select.\n` +
    `- NEVER invent or infer unseen test results or unrevealed imaging reports.\n` +
    `- When asked to define a term, physical sign, lab value, or pathophysiologic concept: explain it clearly and concisely using the numbered verified sources [1]..[N].\n` +
    `- When asked to brainstorm differentials, workup, or management ideas: act as a supportive Socratic attending — help them weigh possibilities, compare mechanisms, highlight clinical safety considerations grounded in [1]..[N], and finish with 1–2 brief guiding questions so they make the final clinical call themselves.`
  );
}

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
  caseContext?: CaseConsultContext,
): Promise<string> {
  const model = resolveModelName(settings);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

  const systemPrompt = caseContext ? buildCaseCompanionSystemPrompt(caseContext) : STRICT_VERIFIED_SYSTEM_PROMPT;
  const caseBlock = caseContext ? `${buildCaseContextPromptBlock(caseContext)}\n\n` : '';
  const prior = buildConversationContext(history);
  const userPrompt =
    caseBlock +
    (prior ? `Recent conversation context:\n${prior}\n\n` : '') +
    `VERIFIED EVIDENCE CONTEXT (${sources.length} peer-reviewed sources):\n\n` +
    `${formatEvidenceContext(sources)}\n\n` +
    `CLINICAL QUESTION:\n${question}\n\n` +
    `Respond strictly using ONLY the numbered sources [1]..[${sources.length}] above.`;

  const res = await postJsonWithTimeout(fetcher, url, {}, {
    systemInstruction: {
      parts: [{ text: systemPrompt }],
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
    if (res.status === 404) {
      throw new Error(`Gemini model "${model}" was not found. Pick another model from the dropdown in AI Settings.`);
    }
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
  caseContext?: CaseConsultContext,
): Promise<string> {
  const meta = getProviderMeta(settings.provider);
  const endpoint = settings.provider === 'custom' ? settings.customEndpoint.trim() : (meta.endpointUrl ?? '');
  if (!endpoint || !/^https?:\/\//i.test(endpoint)) {
    throw new Error('Missing valid HTTPS endpoint URL in AI Settings.');
  }

  const model = resolveModelName(settings);
  const systemPrompt = caseContext ? buildCaseCompanionSystemPrompt(caseContext) : STRICT_VERIFIED_SYSTEM_PROMPT;
  const caseBlock = caseContext ? `${buildCaseContextPromptBlock(caseContext)}\n\n` : '';
  const prior = buildConversationContext(history);
  const userPrompt =
    caseBlock +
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
      { role: 'system', content: systemPrompt },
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
  caseContext?: CaseConsultContext;
  onStatus?: (status: string) => void;
  fetcher?: FetchLike;
}

/**
 * End-to-end Pulse Consult verified clinical consult pipeline:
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
  caseContext,
  onStatus,
  fetcher = fetch,
}: AskMedicalAssistantParams): Promise<ChatMessage> {
  const id = `msg-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  const createdAt = new Date().toISOString();

  onStatus?.('Searching PubMed & Europe PMC…');
  const lastUserTurn = [...history].reverse().find((m) => m.role === 'user')?.content;
  const retrieval = await retrieveVerifiedEvidence(
    question,
    allCases,
    fetcher,
    lastUserTurn,
    caseContext
      ? {
          caseFallbackContext: buildCaseEvidenceAnchor(caseContext),
          excludeCaseIds: caseContext.excludeCaseIds,
        }
      : undefined,
  );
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
          ? await callGeminiSynthesis(question, sources, history, settings, fetcher, caseContext)
          : await callOpenAiCompatibleSynthesis(question, sources, history, settings, fetcher, caseContext);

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
