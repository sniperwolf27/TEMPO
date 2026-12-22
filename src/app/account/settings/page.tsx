import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Suspense } from "react";
import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { signOut } from "@/actions/auth";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { DeleteAccountCard } from "@/components/account/delete-account-card";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Ajustes" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="form" />}>
      <SettingsPageContent />
    </Suspense>
  );
}

async function SettingsPageContent() {
  const profile = await requireUser("/account/settings");
  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader title="Ajustes" className="mb-0 sm:mb-2" />
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Apariencia</CardTitle>
            <CardDescription>
              Elige claro, oscuro o el mismo que tu dispositivo.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ThemeToggle />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Contraseña</CardTitle>
            <CardDescription>Sesión iniciada como {profile.email}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Notificaciones</CardTitle>
            <CardDescription>
              Te enviamos por correo a {profile.email} la confirmación de cada reserva, los cambios que haga el negocio y un
              recordatorio antes de la cita. También los verás en la campana de notificaciones.
            </CardDescription>
          </div>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Cerrar sesión</CardTitle>
            <CardDescription>Cierra tu sesión de Tempo en este dispositivo.</CardDescription>
          </div>
          <form action={signOut}>
            <Button type="submit" variant="secondary">
              <LogOut /> Cerrar sesión
            </Button>
          </form>
        </CardHeader>
      </Card>
      {profile.role !== "admin" && <DeleteAccountCard />}
    </div>
  );
}
