import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types.js';
import { loadEnvConfig } from './env.js';

export type RedPulseSupabaseClient = SupabaseClient<Database>;

/**
 * Creates a standard user-scoped Supabase client using the anon/publishable key.
 * Safe for frontend and authenticated user workflows (enforces RLS).
 */
export function createPublicSupabaseClient(
  url?: string,
  anonKey?: string
): RedPulseSupabaseClient {
  const config = url && anonKey ? { supabaseUrl: url, supabaseAnonKey: anonKey } : loadEnvConfig();

  return createClient<Database>(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

/**
 * Creates a privileged admin/backend Supabase client using the service_role key.
 * NEVER call or import this in frontend browser code.
 */
export function createServiceRoleSupabaseClient(
  url?: string,
  serviceRoleKey?: string
): RedPulseSupabaseClient {
  const config = loadEnvConfig();
  const resolvedUrl = url ?? config.supabaseUrl;
  const resolvedKey = serviceRoleKey ?? config.supabaseServiceRoleKey;

  if (!resolvedKey) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY for service-role client.');
  }

  return createClient<Database>(resolvedUrl, resolvedKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
