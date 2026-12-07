/** Re-export canonical SSR Supabase helper to avoid duplicated cookie client setup. */
export { getServerSupabase as createClient } from './supabase-server';
