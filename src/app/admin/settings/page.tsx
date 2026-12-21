import type { Metadata } from "next";
import { Suspense } from "react";
import { PlatformSettingsForm } from "@/components/admin/platform-settings-form";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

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
  const supabase = await createClient();
  const { data } = await supabase.from("platform_settings").select("*").single();
  const integrations: { name: string; ok: boolean | null; detail: string }[] = [
    { name: "Supabase Auth y base de datos", ok: true, detail: "Conectado" },
    { name: "Administración de Auth (clave secreta)", ok: !!(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY), detail: "Necesaria para bloquear el inicio de sesión de usuarios desactivados en Supabase Auth." },
    { name: "Correo transaccional (SMTP)", ok: null, detail: "Configura SMTP en los ajustes de Supabase Auth para enviar los correos de confirmación y recuperación desde tu dominio. Las notificaciones dentro de la app funcionan sin él." },
  ];
  return (
    <div className="grid gap-6">
      {data && <PlatformSettingsForm settings={data} />}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Integraciones</CardTitle>
            <CardDescription>Se configuran con variables de entorno y desde el panel de Supabase (consulta el README).</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border-subtle">
            {integrations.map((i) => (
              <li key={i.name} className="flex items-start gap-3 py-3">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${i.ok ? "bg-success-solid" : i.ok === null ? "bg-border" : "bg-warning-solid"}`} aria-hidden />
                <div>
                  <div className="text-callout font-medium">{i.name} <span className="text-footnote font-normal text-muted-foreground">· {i.ok ? "Configurado" : i.ok === null ? "Se gestiona en el panel de Supabase" : "Sin configurar"}</span></div>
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
