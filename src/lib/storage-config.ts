export type StorageBackend = 'local' | 'supabase';

export function storageBackend(env: Record<string, string | undefined> = process.env): StorageBackend {
  const backend = env.STORAGE_BACKEND ?? 'local';
  if (backend !== 'local' && backend !== 'supabase') throw new Error('Invalid STORAGE_BACKEND.');
  if (env.VERCEL && env.VERCEL_ENV !== 'production') throw new Error('Database access is disabled in preview deployments.');
  if (env.VERCEL && backend !== 'supabase') throw new Error('Vercel requires Supabase storage.');
  return backend;
}

export function supabaseConfig(env: Record<string, string | undefined> = process.env) {
  if (storageBackend(env) !== 'supabase') throw new Error('Supabase storage is not enabled.');
  const url = new URL(env.SUPABASE_URL || 'invalid:');
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('SUPABASE_URL must be an HTTPS project origin.');
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || key.length < 32 || key.startsWith('sb_publishable_')) throw new Error('Configure a server-only Supabase privileged key.');
  if (env.VERCEL && !env.APP_ORIGIN) throw new Error('APP_ORIGIN is required on Vercel.');
  return { url: url.origin, key };
}

export function configuredOrigin(env: Record<string, string | undefined> = process.env) {
  if (!env.APP_ORIGIN) {
    if (env.VERCEL) throw new Error('APP_ORIGIN is required on Vercel.');
    return null;
  }
  const url = new URL(env.APP_ORIGIN);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('APP_ORIGIN must be an HTTPS origin.');
  return url.origin;
}
