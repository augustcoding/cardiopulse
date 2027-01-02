import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type AuthError, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import {
  parseCloudProgressSnapshot,
  type CloudCaseRow,
  type CloudCaseStatus,
  type CloudProgressSnapshot,
  type UserProfile,
} from '@/engine/cloudSync';
import type { ClinicalCase } from '@/types/case';

const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
const supabasePublishableKey = (process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim();

export const SUPABASE_CONFIGURED =
  supabaseUrl.length > 0 &&
  supabasePublishableKey.length > 0 &&
  /^https?:\/\//i.test(supabaseUrl);

/**
 * Shared Supabase client for CardioPulse.
 * Uses only the public publishable key; all access control is enforced by Postgres RLS.
 */
export const supabase: SupabaseClient | null = SUPABASE_CONFIGURED
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void supabase.auth.startAutoRefresh();
    } else {
      void supabase.auth.stopAutoRefresh();
    }
  });
}

export function isSupabaseConfigured(): boolean {
  return supabase !== null;
}

export type AuthResult =
  | { ok: true; session: Session | null; needsEmailConfirmation: boolean }
  | { ok: false; error: string };

function formatAuthError(err: AuthError | Error | unknown): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return err.message;
  }
  return 'Authentication failed. Please check your credentials and connection.';
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return { ok: false, error: 'Cloud backend is not configured in this build.' };
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) return { ok: false, error: formatAuthError(error) };
  return { ok: true, session: data.session, needsEmailConfirmation: false };
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName?: string,
): Promise<AuthResult> {
  if (!supabase) return { ok: false, error: 'Cloud backend is not configured in this build.' };
  const cleanedName = (displayName ?? '').trim();
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    ...(cleanedName ? { options: { data: { display_name: cleanedName } } } : {}),
  });
  if (error) return { ok: false, error: formatAuthError(error) };
  return {
    ok: true,
    session: data.session,
    needsEmailConfirmation: data.session === null,
  };
}

export async function signOutCloud(): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: true };
  const { error } = await supabase.auth.signOut();
  if (error) return { ok: false, error: formatAuthError(error) };
  return { ok: true };
}

interface RawProfileRow {
  id: string;
  email: string;
  display_name: string;
  role: 'user' | 'admin';
  created_at?: string;
  updated_at?: string;
}

export async function fetchCurrentUserProfile(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, display_name, role, created_at, updated_at')
    .eq('id', userId)
    .single();
  if (error || !data) return null;
  const row = data as RawProfileRow;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role === 'admin' ? 'admin' : 'user',
    ...(row.created_at ? { createdAt: row.created_at } : {}),
    ...(row.updated_at ? { updatedAt: row.updated_at } : {}),
  };
}

export async function pullCloudProgress(
  userId: string,
): Promise<{ ok: true; snapshot: CloudProgressSnapshot | null; updatedAt: string | null } | { ok: false; error: string }> {
  if (!supabase) return { ok: false, error: 'Cloud backend is not configured.' };
  const { data, error } = await supabase
    .from('user_progress')
    .select('payload, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return { ok: false, error: formatAuthError(error) };
  if (!data) return { ok: true, snapshot: null, updatedAt: null };
  const row = data as { payload: unknown; updated_at?: string };
  return {
    ok: true,
    snapshot: parseCloudProgressSnapshot(row.payload),
    updatedAt: row.updated_at ?? null,
  };
}

export async function pushCloudProgress(
  userId: string,
  snapshot: CloudProgressSnapshot,
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  if (!supabase) return { ok: false, error: 'Cloud backend is not configured.' };
  const nowIso = new Date().toISOString();
  const { error } = await supabase.from('user_progress').upsert(
    {
      user_id: userId,
      payload: snapshot,
      updated_at: nowIso,
    },
    { onConflict: 'user_id' },
  );
  if (error) return { ok: false, error: formatAuthError(error) };
  return { ok: true, updatedAt: nowIso };
}

interface RawCloudCaseRow {
  id: string;
  title: string;
  specialty: string;
  difficulty: string;
  status: 'draft' | 'published';
  case_data: ClinicalCase;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

function mapCloudCaseRow(row: RawCloudCaseRow): CloudCaseRow {
  return {
    id: row.id,
    title: row.title,
    specialty: row.specialty,
    difficulty: row.difficulty,
    status: row.status === 'published' ? 'published' : 'draft',
    caseData: { ...row.case_data, createdBy: 'custom' },
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function fetchPublishedCloudCases(): Promise<
  { ok: true; cases: ClinicalCase[] } | { ok: false; error: string }
> {
  if (!supabase) return { ok: false, error: 'Cloud backend is not configured.' };
  const { data, error } = await supabase
    .from('cloud_cases')
    .select('id, title, specialty, difficulty, status, case_data, created_by, created_at, updated_at')
    .eq('status', 'published')
    .order('updated_at', { ascending: false });
  if (error) return { ok: false, error: formatAuthError(error) };
  const rows = (data ?? []) as RawCloudCaseRow[];
  return { ok: true, cases: rows.map((r) => ({ ...r.case_data, createdBy: 'custom' })) };
}

export async function fetchAllAdminCloudCases(): Promise<
  { ok: true; rows: CloudCaseRow[] } | { ok: false; error: string }
> {
  if (!supabase) return { ok: false, error: 'Cloud backend is not configured.' };
  const { data, error } = await supabase
    .from('cloud_cases')
    .select('id, title, specialty, difficulty, status, case_data, created_by, created_at, updated_at')
    .order('updated_at', { ascending: false });
  if (error) return { ok: false, error: formatAuthError(error) };
  const rows = (data ?? []) as RawCloudCaseRow[];
  return { ok: true, rows: rows.map(mapCloudCaseRow) };
}

export async function upsertAdminCloudCase(
  caseData: ClinicalCase,
  status: CloudCaseStatus,
  userId: string,
): Promise<{ ok: true; row: CloudCaseRow } | { ok: false; error: string }> {
  if (!supabase) return { ok: false, error: 'Cloud backend is not configured.' };
  const payload = {
    id: caseData.id,
    title: caseData.title,
    specialty: caseData.specialty,
    difficulty: caseData.difficulty,
    status,
    case_data: { ...caseData, createdBy: 'custom' },
    created_by: userId,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from('cloud_cases')
    .upsert(payload, { onConflict: 'id' })
    .select('id, title, specialty, difficulty, status, case_data, created_by, created_at, updated_at')
    .single();
  if (error || !data) return { ok: false, error: formatAuthError(error) };
  return { ok: true, row: mapCloudCaseRow(data as RawCloudCaseRow) };
}

export async function deleteAdminCloudCase(
  caseId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Cloud backend is not configured.' };
  const { error } = await supabase.from('cloud_cases').delete().eq('id', caseId);
  if (error) return { ok: false, error: formatAuthError(error) };
  return { ok: true };
}

function extFromMime(mimeType: string | undefined, uri: string): { ext: string; contentType: string } {
  const lowerMime = (mimeType ?? '').toLowerCase();
  if (lowerMime === 'image/png' || /\.png(\?|$)/i.test(uri)) {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (lowerMime === 'image/webp' || /\.webp(\?|$)/i.test(uri)) {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  return { ext: 'jpg', contentType: 'image/jpeg' };
}

/**
 * Uploads a clinical image picked on device to Supabase Storage (`clinical-images`).
 * Restricted by Storage RLS strictly to admin accounts.
 */
export async function uploadClinicalImageFromUri(
  uri: string,
  mimeType: string | undefined,
  caseId: string,
): Promise<{ ok: true; publicUrl: string; path: string } | { ok: false; error: string }> {
  if (!supabase) return { ok: false, error: 'Cloud backend is not configured.' };
  try {
    const response = await fetch(uri);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > 5 * 1024 * 1024) {
      return { ok: false, error: 'Image must be 5 MB or smaller.' };
    }
    const { ext, contentType } = extFromMime(mimeType, uri);
    const safeCaseId = (caseId || 'case').toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40) || 'case';
    const filePath = `${safeCaseId}/${Date.now()}-${Math.floor(Math.random() * 1e5)}.${ext}`;

    const { data, error } = await supabase.storage
      .from('clinical-images')
      .upload(filePath, buffer, {
        contentType,
        upsert: true,
      });
    if (error || !data) {
      return { ok: false, error: formatAuthError(error) };
    }
    const { data: pub } = supabase.storage.from('clinical-images').getPublicUrl(data.path);
    return { ok: true, publicUrl: pub.publicUrl, path: data.path };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}
