export interface RedPulseEnvConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey?: string;
}

/**
 * Reads Supabase configuration from environment variables.
 * Works in Node.js (process.env) and Vite-compatible environments (import.meta.env).
 */
export function loadEnvConfig(
  envSource: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}
): RedPulseEnvConfig {
  const supabaseUrl = envSource.SUPABASE_URL ?? envSource.VITE_SUPABASE_URL ?? '';
  const supabaseAnonKey = envSource.SUPABASE_ANON_KEY ?? envSource.VITE_SUPABASE_ANON_KEY ?? '';
  const supabaseServiceRoleKey = envSource.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl) {
    throw new Error('Missing SUPABASE_URL (or VITE_SUPABASE_URL) environment variable.');
  }
  if (!supabaseAnonKey) {
    throw new Error('Missing SUPABASE_ANON_KEY (or VITE_SUPABASE_ANON_KEY) environment variable.');
  }

  return {
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
  };
}
