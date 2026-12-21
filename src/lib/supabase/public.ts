import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { assertSupabaseEnv, env } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Cookie-less anonymous client for public catalog reads. Safe to use inside
 * `"use cache"` scopes because it never touches request data; RLS limits it
 * to what any visitor may see.
 */
export function createPublicClient() {
  assertSupabaseEnv();
  return createSupabaseClient<Database>(env.supabaseUrl, env.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
