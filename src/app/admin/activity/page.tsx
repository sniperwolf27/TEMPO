import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityFeed } from "@/components/admin/activity-feed";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { requireAdmin } from "@/lib/auth";
import { getAuditLog } from "@/lib/queries/admin";

export const metadata: Metadata = { title: "Activity · Admin" };

const TYPES = [
  { value: "all", label: "All" },
  { value: "business", label: "Businesses" },
  { value: "user", label: "Users" },
  { value: "category", label: "Categories" },
  { value: "platform", label: "Settings" },
];

export default function AdminActivityPage(props: PageProps<"/admin/activity">) {
  return (
    <div className="animate-fade-in">
      <PageHeader title="Activity" description="An audit trail of sign-ups, approvals, role changes and settings updates." />
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Activity {...props} />
      </Suspense>
    </div>
  );
}

async function Activity({ searchParams }: PageProps<"/admin/activity">) {
  const sp = await searchParams;
  await requireAdmin();
  const type = typeof sp.type === "string" && TYPES.some((t) => t.value === sp.type) ? sp.type : "all";
  const before = typeof sp.before === "string" && !Number.isNaN(Date.parse(sp.before)) ? sp.before : undefined;
  const PAGE = 40;
  const entries = await getAuditLog({ limit: PAGE, before, type: type === "all" ? undefined : type });
  return (
    <>
      <Segmented ariaLabel="Filter" className="mb-5" value={type} options={TYPES.map((t) => ({ ...t, href: `/admin/activity?type=${t.value}` }))} />
      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-card">
        <ActivityFeed entries={entries} empty="No activity recorded for this filter." />
      </div>
      <div className="mt-4 flex justify-between">
        {before ? <Link href={`/admin/activity?type=${type}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>Newest</Link> : <span />}
        {entries.length === PAGE && (
          <Link href={`/admin/activity?type=${type}&before=${encodeURIComponent(entries[entries.length - 1].created_at)}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Older
          </Link>
        )}
      </div>
    </>
  );
}
