import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight } from "lucide-react";
import { BusinessCard } from "@/components/business/business-card";
import { BusinessLanding } from "@/components/marketing/business-landing";
import { getFeaturedBusinesses, getPlatformPublicSettings } from "@/lib/queries/public";

export const metadata: Metadata = {
  title: { absolute: "Tempo — Agenda online y recordatorios para negocios con citas" },
  description: "Tu enlace de reservas para Instagram y WhatsApp. Tus clientes reservan sin crear cuenta y reciben recordatorios automáticos.",
};

// The home page speaks to business owners: customers arrive through each
// business's own link. Data is read per request (and cached), never at build
// time: the database is not reachable while the app is being built on Railway.
export default function HomePage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <HomePageContent />
    </Suspense>
  );
}

function PageFallback() {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24">
      <div className="mx-auto h-5 w-56 animate-shimmer rounded-full bg-fill" />
      <div className="mx-auto mt-6 h-28 animate-shimmer rounded-3xl bg-fill" />
      <div className="mx-auto mt-8 h-14 max-w-md animate-shimmer rounded-full bg-fill" />
    </div>
  );
}

async function HomePageContent() {
  await connection();
  const [settings, featured] = await Promise.all([getPlatformPublicSettings(), getFeaturedBusinesses(3)]);

  return (
    <>
      <BusinessLanding
        signupOpen={settings.allow_business_signup}
        requireApproval={settings.require_business_approval}
        plan={{
          price: settings.plan_price,
          period: settings.plan_period,
          note: settings.plan_note,
          whatsapp: settings.sales_whatsapp,
          email: settings.support_email,
        }}
      />
      {featured.length > 0 && (
        <section className="border-t border-border-subtle bg-surface-sunken">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-title-2">Así se ve una página de reservas</h2>
                <p className="mt-1 text-callout text-secondary-foreground">Negocios que ya reciben citas con Tempo.</p>
              </div>
              <Link href="/businesses" className="hidden shrink-0 items-center gap-1 text-subhead font-medium text-primary hover:underline sm:inline-flex">
                Ver todos <ArrowRight className="size-4" />
              </Link>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((b) => (
                <BusinessCard key={b.id} business={b} />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
