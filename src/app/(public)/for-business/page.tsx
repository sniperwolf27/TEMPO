import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, BellRing, CalendarRange, Clock3, Globe2, ShieldCheck, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPlatformPublicSettings } from "@/lib/queries/public";

export const metadata: Metadata = {
  title: "Tempo for business",
  description: "Online booking, staff scheduling, a shared calendar and analytics for appointment-based businesses.",
};

const FEATURES = [
  { icon: Globe2, title: "Your own booking page", text: "Customers pick a service, a professional (or anyone available) and a time that’s genuinely free." },
  { icon: CalendarRange, title: "A calendar built for teams", text: "Day, week and month views with every team member side by side. Drag to reschedule; click to book." },
  { icon: UsersRound, title: "Staff schedules", text: "Working hours, breaks, days off and who-does-what. Availability updates instantly everywhere." },
  { icon: ShieldCheck, title: "No double bookings", text: "Every booking is checked in the database itself, so two customers can never take the same slot." },
  { icon: BellRing, title: "Policies that enforce themselves", text: "Minimum notice, booking window, cancellation and reschedule cut-offs, and optional manual confirmation." },
  { icon: BarChart3, title: "Know your numbers", text: "Revenue, completion and no-show rates, busiest hours, popular services and team performance." },
];

export default async function ForBusinessPage() {
  const settings = await getPlatformPublicSettings();
  const open = settings?.allow_business_signup ?? true;
  return (
    <>
      <section className="mx-auto max-w-4xl px-4 pt-16 pb-14 text-center sm:px-6 sm:pt-24">
        <p className="text-subhead font-semibold text-primary">Tempo for business</p>
        <h1 className="mt-3 text-[2.5rem] leading-[1.08] font-semibold tracking-tight text-balance sm:text-[3.5rem]">
          Fill your calendar. <span className="text-secondary-foreground">Not your inbox.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-title-3 font-normal text-secondary-foreground">
          Online booking, team scheduling and a shared calendar for salons, clinics, studios and every business that runs on appointments.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {open ? (
            <Button asChild size="xl">
              <Link href="/register?type=business">Create your business <ArrowRight /></Link>
            </Button>
          ) : (
            <p className="rounded-full bg-fill px-4 py-2 text-callout text-secondary-foreground">New business sign-ups are paused right now.</p>
          )}
          <Button asChild size="xl" variant="secondary">
            <Link href="/businesses">See businesses on Tempo</Link>
          </Button>
        </div>
        {open && settings?.require_business_approval && (
          <p className="mt-4 text-footnote text-muted-foreground">New listings are reviewed before they go live. You can set everything up in the meantime.</p>
        )}
      </section>

      <section className="border-y border-border-subtle bg-surface">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-x-10 gap-y-12 px-4 py-16 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 lg:px-8">
          {FEATURES.map((f) => (
            <div key={f.title}>
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary-tint text-primary">
                <f.icon className="size-5" strokeWidth={1.9} />
              </span>
              <h2 className="mt-4 text-title-3">{f.title}</h2>
              <p className="mt-1.5 text-callout text-secondary-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
        <h2 className="text-center text-title-1">Up and running in three steps</h2>
        <ol className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            ["Create your business", "Name, category, time zone and currency. Your booking page address is reserved instantly."],
            ["Add services and your team", "Set prices, durations and buffers, then choose who offers what and when they work."],
            ["Share your link", "Customers book 24/7. You confirm, reschedule and track everything from the dashboard."],
          ].map(([title, text], i) => (
            <li key={title} className="rounded-3xl border border-border-subtle bg-surface p-6 shadow-card">
              <span className="flex size-8 items-center justify-center rounded-full bg-foreground text-subhead font-semibold text-background">{i + 1}</span>
              <h3 className="mt-4 text-headline">{title}</h3>
              <p className="mt-1 text-callout text-secondary-foreground">{text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12 flex items-center justify-center gap-2 text-subhead text-muted-foreground">
          <Clock3 className="size-4" /> Time-zone aware scheduling, keyboard accessible, and designed for phones first.
        </div>
      </section>
    </>
  );
}
