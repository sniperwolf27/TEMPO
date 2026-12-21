import type { Metadata } from "next";
import { Suspense } from "react";
import { PlatformSettingsForm } from "@/components/admin/platform-settings-form";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "System settings · Admin" };

export default function AdminSettingsPage() {
  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <PageHeader title="System settings" description="Platform-wide configuration." />
      <Suspense fallback={<PageSkeleton variant="form" />}>
        <Settings />
      </Suspense>
    </div>
  );
}

async function Settings() {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("platform_settings").select("*").single();
  const integrations: { name: string; ok: boolean | null; detail: string }[] = [
    { name: "Supabase Auth & Database", ok: true, detail: "Connected" },
    { name: "Auth admin (secret key)", ok: !!(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY), detail: "Needed to block sign-in for deactivated users at the auth layer." },
    { name: "Transactional email (SMTP)", ok: null, detail: "Configure SMTP in Supabase Auth settings to send confirmation and reset emails from your domain. In-app notifications work without it." },
  ];
  return (
    <div className="grid gap-6">
      {data && <PlatformSettingsForm settings={data} />}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Integrations</CardTitle>
            <CardDescription>Configured through environment variables and the Supabase dashboard (see README).</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border-subtle">
            {integrations.map((i) => (
              <li key={i.name} className="flex items-start gap-3 py-3">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${i.ok ? "bg-success-solid" : i.ok === null ? "bg-border" : "bg-warning-solid"}`} aria-hidden />
                <div>
                  <div className="text-callout font-medium">{i.name} <span className="text-footnote font-normal text-muted-foreground">· {i.ok ? "Configured" : i.ok === null ? "Managed in the Supabase dashboard" : "Not configured"}</span></div>
                  <p className="text-footnote text-muted-foreground">{i.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
