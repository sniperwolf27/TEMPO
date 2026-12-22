import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Elige una nueva contraseña" };

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <AuthCard title="Elige una nueva contraseña" subtitle="Usa una que no utilices en ningún otro sitio.">
      <Suspense fallback={<Skeleton className="h-56" />}>
        <ResetContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function ResetContent({ searchParams }: { searchParams: PageProps<"/reset-password">["searchParams"] }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || token.length < 20) {
    return (
      <div className="text-center">
        <p className="text-callout text-secondary-foreground">Este enlace no es válido o está incompleto.</p>
        <Link href="/forgot-password" className="mt-4 inline-block font-medium text-primary hover:underline">
          Solicitar un enlace nuevo
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm token={token} />;
}
