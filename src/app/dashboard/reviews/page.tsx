import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { ReviewList, Stars, type ReviewRow } from "@/components/reviews/review-list";
import { PageHeader } from "@/components/ui/page-header";
import { db, requireBusiness } from "@/lib/auth";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Opiniones" };

export default function ReviewsPage() {
  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Reviews />
      </Suspense>
    </div>
  );
}

async function Reviews() {
  const { business } = await requireBusiness();
  const [reviews, [summary]] = await db((tx) =>
    Promise.all([
      tx<ReviewRow[]>`select id, author_name, service_name, rating, comment, is_hidden, created_at
                      from public.reviews where business_id = ${business.id} order by created_at desc limit 200`,
      tx<{ average: number | null; total: number }[]>`select * from public.business_rating(${business.id})`,
    ]),
  );
  return (
    <>
      <PageHeader
        title="Opiniones"
        description="Lo que dicen tus clientes. Se publican en tu página de reservas; si alguna es abusiva, escríbenos para revisarla."
      />
      {summary?.total ? (
        <div className="mb-6 flex items-center gap-4 rounded-2xl bg-surface p-5 shadow-card ring-1 ring-border-subtle">
          <div className="text-large-title">{formatNumber(summary.average ?? 0)}</div>
          <div>
            <Stars rating={Math.round(summary.average ?? 0)} />
            <div className="mt-1 text-subhead text-secondary-foreground">{summary.total} opiniones publicadas</div>
          </div>
        </div>
      ) : null}
      <ReviewList reviews={[...reviews]} />
    </>
  );
}
