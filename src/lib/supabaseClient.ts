import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
let cachedClient: ReturnType<typeof createClient> | null = null;

type SupabaseConfigIssue = 'missing_env' | 'secret_key_in_browser' | null;

function getConfigIssue(): SupabaseConfigIssue {
  if (!supabaseUrl || !supabaseAnonKey) {
    return 'missing_env';
  }

  if (supabaseAnonKey.startsWith('REPLACE_WITH_') || supabaseAnonKey.startsWith('your_')) {
    return 'missing_env';
  }

  // `sb_secret_*` keys are server-only and must never be used in browser code.
  if (supabaseAnonKey.startsWith('sb_secret_')) {
    return 'secret_key_in_browser';
  }

  return null;
}

export function getSupabaseClientConfigIssue(): SupabaseConfigIssue {
  return getConfigIssue();
}

export function getSupabaseClient() {
  if (getConfigIssue()) {
    return null;
  }

  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey);
  }

  return cachedClient;
}
