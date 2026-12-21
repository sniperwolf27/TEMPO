import Link from "next/link";
import { Building2, Settings, Shapes, UserRound } from "lucide-react";
import { timeAgo } from "@/lib/format";
import type { AuditEntry } from "@/lib/queries/admin";
import { cn } from "@/lib/utils";

const ICONS = { business: Building2, user: UserRound, category: Shapes, platform: Settings } as const;
const TONE: Record<string, string> = {
  "business.status_changed": "bg-warning-tint text-warning",
  "business.created": "bg-primary-tint text-primary",
  "user.signed_up": "bg-success-tint text-success",
  "user.deactivated": "bg-destructive-tint text-destructive",
};

function hrefFor(e: AuditEntry) {
  if (e.target_type === "business" && e.target_id) return `/admin/businesses?id=${e.target_id}`;
  if (e.target_type === "user" && e.target_id) return `/admin/users?id=${e.target_id}`;
  if (e.target_type === "category") return "/admin/categories";
  if (e.target_type === "platform") return "/admin/settings";
  return null;
}

export function ActivityFeed({ entries, empty = "Aún no hay actividad." }: { entries: AuditEntry[]; empty?: string }) {
  if (entries.length === 0) return <p className="py-6 text-center text-callout text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y divide-border-subtle">
      {entries.map((e) => {
        const Icon = ICONS[e.target_type as keyof typeof ICONS] ?? Settings;
        const href = hrefFor(e);
        const body = (
          <>
            <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full bg-fill text-secondary-foreground", TONE[e.action])}>
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-callout">{e.summary}</div>
              <div className="truncate text-footnote text-muted-foreground">
                {e.actor && e.action !== "user.signed_up" ? `por ${e.actor.full_name || e.actor.email} · ` : ""}
                {timeAgo(e.created_at)}
                {typeof e.details?.reason === "string" && e.details.reason ? ` · “${e.details.reason}”` : ""}
              </div>
            </div>
          </>
        );
        return (
          <li key={e.id}>
            {href ? (
              <Link href={href} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-fill/30 sm:px-6">{body}</Link>
            ) : (
              <div className="flex items-center gap-3 px-5 py-3 sm:px-6">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
