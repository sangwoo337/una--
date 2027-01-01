import { createClient } from '@supabase/supabase-js';

function cleanSupabaseUrl(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/\/(rest|auth|storage|graphql)\/v\d+\/?$/i, '')
    .replace(/\/+$/, '');
}

export function createAdminSupabase() {
  const url = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return createClient(url, key, { auth: { persistSession: false } });
}
