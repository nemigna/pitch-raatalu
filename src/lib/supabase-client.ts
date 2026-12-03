import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { supabaseConfig } from './storage-config';

export function supabase() {
  const { url, key } = supabaseConfig();
  return createClient(url, key, {
    db: { retry: false },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(15_000) }) },
  });
}
