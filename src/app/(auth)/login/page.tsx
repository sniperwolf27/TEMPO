import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <AuthCard
      title="Hola de nuevo"
      subtitle="Inicia sesión para gestionar tus reservas."
      footer={
        <>
          ¿Eres nuevo en Tempo?{" "}
          <Link href="/register" className="font-medium text-primary hover:underline">
            Crea una cuenta
          </Link>
        </>
      }
    >
      <Suspense fallback={<FormSkeleton />}>
        <LoginForm />
      </Suspense>
      <DemoAccounts />
    </AuthCard>
  );
}

function FormSkeleton() {
  return (
    <div className="grid gap-4">
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
      <Skeleton className="h-11 rounded-full" />
    </div>
  );
}

function DemoAccounts() {
  if (process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS !== "true") return null;
  return (
    <details className="mt-6 rounded-xl bg-fill/60 px-4 py-3 text-footnote text-secondary-foreground">
      <summary className="cursor-pointer font-medium text-foreground">Cuentas de demostración</summary>
      <ul className="mt-2 grid gap-1">
        <li><span className="font-mono">customer@tempo.app</span> — cliente</li>
        <li><span className="font-mono">owner@tempo.app</span> — dueño de negocio</li>
        <li><span className="font-mono">admin@tempo.app</span> — administrador de la plataforma</li>
        <li>Contraseña: <span className="font-mono">Password123!</span></li>
      </ul>
    </details>
  );
}
