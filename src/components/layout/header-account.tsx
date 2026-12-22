import Link from "next/link";
import { Button } from "@/components/ui/button";
import { db, getCurrentProfile, getMemberships } from "@/lib/auth";
import { NotificationsButton, type NotificationItem } from "./notifications-button";
import { UserMenu } from "./user-menu";

/** Session-dependent part of headers. Always rendered inside <Suspense>. */
export async function HeaderAccount({ compact = false }: { compact?: boolean }) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return (
      <div className="flex items-center gap-1.5">
        <Button asChild variant="ghost" size="sm">
          <Link href="/login">Entrar</Link>
        </Button>
        {!compact && (
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/register?type=business">Registra tu negocio</Link>
          </Button>
        )}
      </div>
    );
  }
  const [notifications, memberships] = await Promise.all([
    db((tx) => tx<NotificationItem[]>`
      select id, title, body, link, read_at, created_at from public.notifications
      order by created_at desc limit 12`),
    getMemberships(),
  ]);
  return (
    <div className="flex items-center gap-1">
      <NotificationsButton items={[...notifications]} />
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
