"use server";

import { refresh } from "next/cache";
import { db, getCurrentProfile } from "@/lib/auth";

export async function markNotificationsRead(ids?: string[]) {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false as const };
  const valid = ids?.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  let ok = true;
  try {
    await db((tx) => tx`
      update public.notifications set read_at = now()
      where user_id = ${profile.id} and read_at is null
        ${valid?.length ? tx`and id = any(${valid}::uuid[])` : tx``}`);
  } catch (error) {
    console.error("[notifications]", error);
    ok = false;
  }
  refresh();
  return { ok };
}
