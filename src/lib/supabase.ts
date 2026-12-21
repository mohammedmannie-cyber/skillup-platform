import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const legacyAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const apiKey = publishableKey || legacyAnonKey;

export const supabaseUrl = url ?? "";
export const supabaseApiKey = apiKey ?? "";
export const isSupabaseConfigured = Boolean(url && apiKey);
export const supabase = isSupabaseConfigured
  ? createClient(url!, apiKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
  : null;
