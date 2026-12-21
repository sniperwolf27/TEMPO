"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";

export async function markNotificationsRead(ids?: string[]) {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false as const };
  const supabase = await createClient();
  let query = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", profile.id).is("read_at", null);
  if (ids?.length) query = query.in("id", ids);
  const { error } = await query;
  refresh();
  return { ok: !error };
}
