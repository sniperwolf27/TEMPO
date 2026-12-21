import type { Metadata } from "next";
import { Suspense } from "react";
import { PlatformSettingsForm } from "@/components/admin/platform-settings-form";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/auth";
import type { Tables } from "@/lib/database.types";
import { emailConfigured } from "@/lib/email";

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
  const integrations: { name: string; ok: boolean | null; detail: string }[] = [
    { name: "Base de datos PostgreSQL", ok: true, detail: "Conectada" },
    {
      name: "Secreto de sesión (AUTH_SECRET)",
      ok: (process.env.AUTH_SECRET?.length ?? 0) >= 32,
      detail: "Firma las cookies de sesión. Debe tener al menos 32 caracteres y no cambiar entre despliegues.",
    },
    {
      name: "Correo transaccional (SMTP)",
      ok: emailConfigured(),
      detail: "Define SMTP_URL y EMAIL_FROM para enviar los correos de recuperación de contraseña. Las notificaciones dentro de la app funcionan sin él.",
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
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
