import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getCurrentProfile, getMemberships } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NotificationsButton } from "./notifications-button";
import { UserMenu } from "./user-menu";

/** Session-dependent part of headers. Always rendered inside <Suspense>. */
export async function HeaderAccount({ compact = false }: { compact?: boolean }) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return (
      <div className="flex items-center gap-1.5">
        <Button asChild variant="ghost" size="sm">
          <Link href="/login">Iniciar sesión</Link>
        </Button>
        {!compact && (
          <Button asChild size="sm">
            <Link href="/register">Empezar</Link>
          </Button>
        )}
      </div>
    );
  }
  const supabase = await createClient();
  const [{ data: notifications }, memberships] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, title, body, link, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(12),
    getMemberships(),
  ]);
  return (
    <div className="flex items-center gap-1">
      <NotificationsButton items={notifications ?? []} />
      <UserMenu
        user={{
          fullName: profile.full_name || profile.email,
          email: profile.email,
          avatarUrl: profile.avatar_url,
          role: profile.role,
          hasBusiness: memberships.length > 0,
        }}
      />
    </div>
  );
}

export function HeaderAccountSkeleton() {
  return <div aria-hidden className="h-8 w-28 animate-shimmer rounded-full bg-fill" />;
}
