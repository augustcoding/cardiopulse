import { validateCases } from '@/engine/caseValidator';
import type { ClinicalCase } from '@/types/case';

export const DEFAULT_GITHUB_REPO = 'augustcoding/cardiopulse';
export const DEFAULT_CASES_FEED_PATH = 'cases-feed';

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const FETCH_TIMEOUT_MS = 15_000;

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string | null;
  releaseUrl: string;
  apkName: string | null;
  apkUrl: string | null;
  apkSizeBytes: number | null;
  hasUpdate: boolean;
}

export type AppUpdateCheckResult =
  | { ok: true; info: AppUpdateInfo }
  | { ok: false; error: string };

export interface RemoteCasesSyncResult {
  ok: true;
  repo: string;
  filesScanned: number;
  newCases: ClinicalCase[];
  alreadyInstalledCount: number;
  fileErrors: string[];
  warnings: string[];
}

export type RemoteCasesCheckResult =
  | RemoteCasesSyncResult
  | { ok: false; error: string };

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Normalises "owner/repo" or a full "https://github.com/owner/repo(.git)" URL. */
export function normalizeGithubRepo(input: string): string | null {
  const trimmed = input.trim().replace(/\/+$/, '').replace(/\.git$/i, '');
  if (trimmed.length === 0) return null;

  const urlMatch = trimmed.match(/^https?:\/\/(?:www\.)?github\.com\/([^/\s]+\/[^/\s]+)(?:\/.*)?$/i);
  const candidate = urlMatch?.[1] ?? trimmed;
  return REPO_PATTERN.test(candidate) ? candidate : null;
}

/** Parses "v1.2.3", "1.2.3-beta.1", or "1.2" into numeric [major, minor, patch]. */
export function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = raw.trim().replace(/^v/i, '').split(/[-+]/)[0] ?? '';
  const parts = cleaned.split('.');
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : Number.NaN));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

/** Returns > 0 if `a > b`, < 0 if `a < b`, 0 if equal (falls back to lexicographical compare). */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return a.trim().localeCompare(b.trim());
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Parses a GitHub `/releases/latest` JSON payload into structured update metadata. */
export function parseLatestRelease(raw: unknown, currentVersion: string): AppUpdateInfo | null {
  if (!isRecord(raw)) return null;
  const tagName = typeof raw.tag_name === 'string' ? raw.tag_name.trim() : '';
  if (!tagName) return null;

  const latestVersion = tagName.replace(/^v/i, '');
  const releaseName = typeof raw.name === 'string' && raw.name.trim().length > 0 ? raw.name.trim() : `CardioPulse ${tagName}`;
  const releaseNotes = typeof raw.body === 'string' ? raw.body.trim() : '';
  const publishedAt = typeof raw.published_at === 'string' ? raw.published_at : null;
  const releaseUrl = typeof raw.html_url === 'string' ? raw.html_url : '';

  let apkName: string | null = null;
  let apkUrl: string | null = null;
  let apkSizeBytes: number | null = null;

  if (Array.isArray(raw.assets)) {
    for (const asset of raw.assets) {
      if (!isRecord(asset)) continue;
      const name = typeof asset.name === 'string' ? asset.name : '';
      const url = typeof asset.browser_download_url === 'string' ? asset.browser_download_url : '';
      if (name.toLowerCase().endsWith('.apk') && url.length > 0) {
        apkName = name;
        apkUrl = url;
        apkSizeBytes = typeof asset.size === 'number' && Number.isFinite(asset.size) ? asset.size : null;
        break;
      }
    }
  }

  return {
    currentVersion: currentVersion.replace(/^v/i, ''),
    latestVersion,
    tagName,
    releaseName,
    releaseNotes,
    publishedAt,
    releaseUrl,
    apkName,
    apkUrl,
    apkSizeBytes,
    hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
  };
}

/**
 * Splits a parsed JSON case payload into brand-new valid cases vs already-installed IDs,
 * mutating `seenIds` as new cases are accepted so multiple files never collide.
 */
export function extractNewCasesFromPayload(
  parsed: unknown,
  seenIds: Set<string>,
): { added: ClinicalCase[]; skippedIds: string[]; errors: string[]; warnings: string[] } {
  let rawItems: unknown[];
  if (Array.isArray(parsed)) {
    rawItems = parsed;
  } else if (isRecord(parsed) && Array.isArray(parsed.cases)) {
    rawItems = parsed.cases;
  } else if (isRecord(parsed)) {
    rawItems = [parsed];
  } else {
    return { added: [], skippedIds: [], errors: ['Expected a JSON case object or array of cases.'], warnings: [] };
  }

  const skippedIds: string[] = [];
  const candidates: unknown[] = [];

  for (const item of rawItems) {
    if (isRecord(item) && typeof item.id === 'string' && seenIds.has(item.id.trim())) {
      skippedIds.push(item.id.trim());
      continue;
    }
    candidates.push(item);
  }

  if (candidates.length === 0) {
    return { added: [], skippedIds, errors: [], warnings: [] };
  }

  const validation = validateCases(candidates, seenIds);
  if (!validation.ok) {
    return { added: [], skippedIds, errors: validation.errors, warnings: validation.warnings };
  }

  for (const c of validation.cases) {
    seenIds.add(c.id);
    if (c.followUp) seenIds.add(c.followUp.id);
  }

  return { added: validation.cases, skippedIds, errors: [], warnings: validation.warnings };
}

async function fetchWithTimeout(fetcher: FetchLike, url: string, headers: Record<string, string>): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    return await fetcher(url, {
      method: 'GET',
      headers,
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function friendlyFetchError(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === 'AbortError') return 'Request timed out. Check your internet connection and try again.';
    const msg = err.message.toLowerCase();
    if (msg.includes('network') || msg.includes('failed to fetch') || msg.includes('offline')) {
      return 'No internet connection. Connect to Wi-Fi or mobile data and try again.';
    }
    return err.message;
  }
  return 'Could not reach GitHub. Check your internet connection and try again.';
}

function githubApiHeaders(): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

/** Checks GitHub Releases for a newer CardioPulse Android APK. */
export async function checkAppUpdate(
  repoInput: string,
  currentVersion: string,
  fetcher: FetchLike = fetch,
): Promise<AppUpdateCheckResult> {
  const repo = normalizeGithubRepo(repoInput);
  if (!repo) {
    return { ok: false, error: 'Invalid GitHub repository format. Use "owner/repo", e.g. augustcoding/cardiopulse.' };
  }

  const url = `https://api.github.com/repos/${repo}/releases/latest`;
  let res: Response;
  try {
    res = await fetchWithTimeout(fetcher, url, githubApiHeaders());
  } catch (err) {
    return { ok: false, error: friendlyFetchError(err) };
  }

  if (res.status === 404) {
    return { ok: false, error: `No published releases found on github.com/${repo} yet.` };
  }
  if (res.status === 403 || res.status === 429) {
    return { ok: false, error: 'GitHub API rate limit reached. Please wait a few minutes and try again.' };
  }
  if (!res.ok) {
    return { ok: false, error: `GitHub returned HTTP ${res.status} while checking for updates.` };
  }

  let data: unknown;
  try {
    data = (await res.json()) as unknown;
  } catch {
    return { ok: false, error: 'Received an unexpected response from GitHub Releases.' };
  }

  const info = parseLatestRelease(data, currentVersion);
  if (!info) {
    return { ok: false, error: 'Latest GitHub release is missing version metadata.' };
  }
  return { ok: true, info };
}

interface GithubContentEntry {
  name: string;
  type: string;
  download_url: string | null;
}

/**
 * Fetches all `.json` case files from `cases-feed/` on GitHub, validates them,
 * and returns only cases that are not already installed on this device.
 */
export async function fetchRemoteCases(
  repoInput: string,
  existingIds: Iterable<string>,
  fetcher: FetchLike = fetch,
  feedPath: string = DEFAULT_CASES_FEED_PATH,
): Promise<RemoteCasesCheckResult> {
  const repo = normalizeGithubRepo(repoInput);
  if (!repo) {
    return { ok: false, error: 'Invalid GitHub repository format. Use "owner/repo", e.g. augustcoding/cardiopulse.' };
  }

  const listUrl = `https://api.github.com/repos/${repo}/contents/${encodeURIComponent(feedPath)}`;
  let listRes: Response;
  try {
    listRes = await fetchWithTimeout(fetcher, listUrl, githubApiHeaders());
  } catch (err) {
    return { ok: false, error: friendlyFetchError(err) };
  }

  if (listRes.status === 404) {
    return {
      ok: true,
      repo,
      filesScanned: 0,
      newCases: [],
      alreadyInstalledCount: 0,
      fileErrors: [],
      warnings: [`No "${feedPath}/" folder found on github.com/${repo} yet.`],
    };
  }
  if (listRes.status === 403 || listRes.status === 429) {
    return { ok: false, error: 'GitHub API rate limit reached. Please wait a few minutes and try again.' };
  }
  if (!listRes.ok) {
    return { ok: false, error: `GitHub returned HTTP ${listRes.status} while reading ${feedPath}/.` };
  }

  let rawEntries: unknown;
  try {
    rawEntries = (await listRes.json()) as unknown;
  } catch {
    return { ok: false, error: 'Could not read the GitHub cases-feed directory listing.' };
  }

  if (!Array.isArray(rawEntries)) {
    return { ok: false, error: `Expected "${feedPath}" to be a folder of .json case files on GitHub.` };
  }

  const jsonFiles: GithubContentEntry[] = [];
  for (const entry of rawEntries) {
    if (!isRecord(entry)) continue;
    const name = typeof entry.name === 'string' ? entry.name : '';
    const type = typeof entry.type === 'string' ? entry.type : '';
    const downloadUrl = typeof entry.download_url === 'string' ? entry.download_url : null;
    if (type === 'file' && name.toLowerCase().endsWith('.json') && downloadUrl) {
      jsonFiles.push({ name, type, download_url: downloadUrl });
    }
  }

  const seenIds = new Set<string>(existingIds);
  const newCases: ClinicalCase[] = [];
  let alreadyInstalledCount = 0;
  const fileErrors: string[] = [];
  const warnings: string[] = [];
  const cacheBust = Date.now();

  for (const file of jsonFiles) {
    const rawUrl = file.download_url!;
    const sep = rawUrl.includes('?') ? '&' : '?';
    let fileRes: Response;
    try {
      fileRes = await fetchWithTimeout(fetcher, `${rawUrl}${sep}t=${cacheBust}`, { Accept: 'application/json' });
    } catch (err) {
      fileErrors.push(`${file.name}: ${friendlyFetchError(err)}`);
      continue;
    }

    if (!fileRes.ok) {
      fileErrors.push(`${file.name}: HTTP ${fileRes.status}`);
      continue;
    }

    let parsed: unknown;
    try {
      parsed = (await fileRes.json()) as unknown;
    } catch {
      fileErrors.push(`${file.name}: invalid JSON syntax`);
      continue;
    }

    const extracted = extractNewCasesFromPayload(parsed, seenIds);
    alreadyInstalledCount += extracted.skippedIds.length;
    newCases.push(...extracted.added);
    for (const w of extracted.warnings) warnings.push(`${file.name}: ${w}`);
    for (const e of extracted.errors.slice(0, 3)) fileErrors.push(`${file.name} → ${e}`);
  }

  return {
    ok: true,
    repo,
    filesScanned: jsonFiles.length,
    newCases,
    alreadyInstalledCount,
    fileErrors,
    warnings,
  };
}
