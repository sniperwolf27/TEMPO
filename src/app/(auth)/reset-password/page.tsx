import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = { title: "Elige una nueva contraseña" };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Elige una nueva contraseña" subtitle="Usa una que no utilices en ningún otro sitio.">
      <ResetPasswordForm />
    </AuthCard>
  );
}
