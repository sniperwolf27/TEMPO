import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { assertSupabaseEnv, env } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Request-scoped Supabase client acting as the signed-in user. Every query
 * runs through Row Level Security with the user's JWT.
 */
export async function createClient() {
  assertSupabaseEnv();
  const cookieStore = await cookies();
  // Auth helpers read the clock (token expiry); mark this as request-time work.
  await io();
  return createServerClient<Database>(env.supabaseUrl, env.supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are refreshed by the proxy instead.
        }
      },
    },
  });
}

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;
