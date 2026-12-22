import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewModerationButton } from "@/components/admin/review-moderation-button";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { ReviewList, type ReviewRow } from "@/components/reviews/review-list";
import { PageHeader } from "@/components/ui/page-header";
import { db, requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Opiniones · Admin" };

export default function AdminReviewsPage() {
  return (
    <div className="mx-auto max-w-4xl animate-fade-in">
      <PageHeader title="Opiniones" description="Oculta las opiniones abusivas o falsas. Una opinión oculta deja de verse y de contar en la puntuación." />
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Reviews />
      </Suspense>
    </div>
  );
}

async function Reviews() {
  await requireAdmin();
  const reviews = await db((tx) => tx<ReviewRow[]>`
    select r.id, r.author_name, r.service_name, r.rating, r.comment, r.is_hidden, r.created_at, b.name as business_name
    from public.reviews r join public.businesses b on b.id = r.business_id
    order by (r.rating <= 2) desc, r.created_at desc
    limit 200`);
  return <ReviewList reviews={[...reviews]} action={(r) => <ReviewModerationButton id={r.id} hidden={r.is_hidden} />} />;
}
