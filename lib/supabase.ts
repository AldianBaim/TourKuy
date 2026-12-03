import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes("your-project") &&
    !supabaseAnonKey.includes("your-anon-key"),
);

// Fallback placeholder allows static builds to succeed before env vars are populated.
const resolvedUrl = supabaseUrl || "https://placeholder.supabase.co";
const resolvedAnonKey = supabaseAnonKey || "placeholder-anon-key";

export const supabase: SupabaseClient<Database> = createClient<Database>(
  resolvedUrl,
  resolvedAnonKey,
  {
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  },
);
