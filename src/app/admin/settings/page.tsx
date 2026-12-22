import type { Metadata } from "next";
import { Suspense } from "react";
import { PlatformSettingsForm } from "@/components/admin/platform-settings-form";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/auth";
import type { Tables } from "@/lib/database.types";
import { EmailLog, type EmailLogRow } from "@/components/admin/email-log";
import { TestEmailButton } from "@/components/admin/test-email-button";
import { asSystem } from "@/lib/db";
import { emailProvider, emailSender } from "@/lib/email";

export const metadata: Metadata = { title: "Configuración · Admin" };

export default function AdminSettingsPage() {
  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <PageHeader title="Configuración" description="Ajustes de toda la plataforma." />
      <Suspense fallback={<PageSkeleton variant="form" />}>
        <Settings />
      </Suspense>
    </div>
  );
}

async function Settings() {
  await requireAdmin();
  const [data] = await db((tx) => tx<Tables<"platform_settings">[]>`select * from public.platform_settings limit 1`);
  const provider = emailProvider();
  const emailLog = await asSystem((tx) => tx<EmailLogRow[]>`
    select e.id, e.kind, e.created_at, e.sent_at, e.attempts, e.last_error,
           b.name as business_name, c.full_name as customer_name, coalesce(c.email, p.email) as customer_email
    from public.email_events e
    left join public.appointments a on a.id = e.appointment_id
    left join public.businesses b on b.id = a.business_id
    left join public.customers c on c.id = a.customer_id
    left join public.profiles p on p.id = c.user_id
    order by e.id desc limit 15`);
  const integrations: { name: string; ok: boolean | null; detail: string; action?: React.ReactNode }[] = [
    { name: "Base de datos PostgreSQL", ok: true, detail: "Conectada" },
    {
      name: "Secreto de sesión (AUTH_SECRET)",
      ok: (process.env.AUTH_SECRET?.length ?? 0) >= 32,
      detail: "Firma las cookies de sesión. Debe tener al menos 32 caracteres y no cambiar entre despliegues.",
    },
    {
      name: provider === "smtp" ? "Correo transaccional (SMTP)" : "Correo transaccional (Resend)",
      ok: provider !== null,
      detail: provider
        ? `Remitente: ${emailSender()}.${provider === "resend" && !process.env.EMAIL_FROM ? " Es el remitente de prueba de Resend: solo entrega al correo de tu cuenta de Resend. Verifica tu dominio y define EMAIL_FROM." : ""} Se usa para recuperar contraseñas, confirmar reservas sin cuenta y avisar de cambios de hora.`
        : "Define RESEND_API_KEY y EMAIL_FROM para enviar correos de recuperación de contraseña, confirmaciones de reservas sin cuenta y avisos de cambios. Las notificaciones dentro de la app funcionan sin él.",
      action: <TestEmailButton disabled={!provider} />,
    },
  ];
  return (
    <div className="grid gap-6">
      {data && <PlatformSettingsForm settings={data} />}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Integraciones</CardTitle>
            <CardDescription>Se configuran con variables de entorno (consulta el README).</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border-subtle">
            {integrations.map((i) => (
              <li key={i.name} className="flex items-start gap-3 py-3">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${i.ok ? "bg-success-solid" : i.ok === null ? "bg-border" : "bg-warning-solid"}`} aria-hidden />
                <div>
                  <div className="text-callout font-medium">{i.name} <span className="text-footnote font-normal text-muted-foreground">· {i.ok ? "Configurado" : "Sin configurar"}</span></div>
                  <p className="text-footnote text-muted-foreground">{i.detail}</p>
                  {i.action && <div className="mt-2">{i.action}</div>}
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <EmailLog rows={[...emailLog]} />
    </div>
  );
}
