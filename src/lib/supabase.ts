import { createClient, type SupabaseClient, type User as SupabaseUser } from '@supabase/supabase-js';

export const SUPABASE_STORAGE_BUCKET = 'credicontrol-files';

const rawUrlInput = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const rawUrl = rawUrlInput.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
const rawAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  '';

export const isSupabaseConfigured = Boolean(
  rawUrl && rawAnonKey && /^https?:\/\//i.test(rawUrl),
);

const safeUrl = isSupabaseConfigured ? rawUrl : 'https://placeholder.supabase.co';
const safeKey = isSupabaseConfigured ? rawAnonKey : 'public-anon-key-placeholder';

export const supabase: SupabaseClient = createClient(safeUrl, safeKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'credicontrol_supabase_auth',
  },
});

export type Unsubscribe = () => void;

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  providerData: Array<{ providerId: string; email?: string | null }>;
  metadata: {
    creationTime?: string;
    lastSignInTime?: string;
  };
}

export function mapSupabaseUser(user: SupabaseUser | null): AppUser | null {
  if (!user) return null;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    user.email?.split('@')[0] ||
    'Usuario';
  const rawAvatar =
    (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
    (typeof meta.picture === 'string' && meta.picture.trim()) ||
    null;

  const identities = Array.isArray(user.identities) ? user.identities : [];
  const appMetaProvider =
    typeof user.app_metadata?.provider === 'string' ? user.app_metadata.provider : '';

  const providers =
    identities.length > 0
      ? identities.map((id) => ({
          providerId: id.provider === 'email' ? 'password' : id.provider,
          email: user.email ?? null,
        }))
      : appMetaProvider
        ? [{ providerId: appMetaProvider === 'email' ? 'password' : appMetaProvider, email: user.email ?? null }]
        : [];

  return {
    uid: user.id,
    email: user.email ?? null,
    displayName: rawName,
    photoURL: rawAvatar,
    emailVerified: Boolean(user.email_confirmed_at || user.confirmed_at),
    providerData: providers,
    metadata: {
      creationTime: user.created_at,
      lastSignInTime: user.last_sign_in_at,
    },
  };
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function assertSupabaseConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el entorno para conectar con Supabase.',
    );
  }
}

export function handleSupabaseError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : String(error);

  console.error('Supabase Error:', JSON.stringify({ error: message, operationType, path }));
  throw new Error(message || 'No se pudo completar la operación en Supabase.');
}

export function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  const msg = String((error as { message?: unknown }).message ?? '');
  return code === '23505' || /duplicate key|unique constraint/i.test(msg);
}

export async function createPrivateSignedUrl(
  storagePath: string,
  expiresInSeconds = 60 * 60 * 24 * 365,
): Promise<string> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'No se pudo generar el enlace seguro del archivo.');
  }
  return data.signedUrl;
}
