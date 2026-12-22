import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AcceptInvitationButton } from "@/components/dashboard/accept-invitation-button";
import { BusinessLogo } from "@/components/business/business-cover";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentProfile } from "@/lib/auth";
import { asUser } from "@/lib/db";

export const metadata: Metadata = { title: "Invitación", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Info = { email: string; role: "manager" | "staff"; business_name: string; business_logo: string | null; expired: boolean; accepted: boolean };

export default function InvitationPage({ params }: PageProps<"/invitacion/[token]">) {
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-20">
      <Suspense fallback={<Skeleton className="h-72 rounded-3xl" />}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: { params: PageProps<"/invitacion/[token]">["params"] }) {
  const { token } = await params;
  if (!/^[0-9a-f]{48}$/.test(token)) notFound();
  const [row] = await asUser(null, (tx) => tx<{ info: Info | null }[]>`select public.invitation_info(${token}) as info`);
  const info = row?.info;
  if (!info) notFound();
  const profile = await getCurrentProfile();
  const next = encodeURIComponent(`/invitacion/${token}`);
  const role = info.role === "manager" ? "gerente" : "miembro del equipo";

  return (
    <div className="rounded-3xl border border-border-subtle bg-surface p-8 text-center shadow-card">
      <BusinessLogo name={info.business_name} src={info.business_logo} size="lg" className="mx-auto" />
      <h1 className="mt-5 text-title-2">Únete a {info.business_name}</h1>
      {info.accepted ? (
        <>
          <p className="mt-2 text-callout text-secondary-foreground">Esta invitación ya se aceptó.</p>
          <Button asChild size="lg" className="mt-6 w-full"><Link href="/dashboard">Ir al panel</Link></Button>
        </>
      ) : info.expired ? (
        <p className="mt-2 text-callout text-secondary-foreground">La invitación caducó. Pide a {info.business_name} que te envíe una nueva.</p>
      ) : !profile ? (
        <>
          <p className="mt-2 text-callout text-secondary-foreground">
            Te invitaron como {role}. Entra o crea tu cuenta con <strong className="text-foreground">{info.email}</strong> para aceptar.
          </p>
          <div className="mt-6 grid gap-2">
            <Button asChild size="lg"><Link href={`/register?next=${next}&email=${encodeURIComponent(info.email)}`}>Crear cuenta</Link></Button>
            <Button asChild size="lg" variant="secondary"><Link href={`/login?next=${next}`}>Ya tengo cuenta</Link></Button>
          </div>
        </>
      ) : profile.email !== info.email ? (
        <p className="mt-2 text-callout text-secondary-foreground">
          Esta invitación es para <strong className="text-foreground">{info.email}</strong>, pero entraste como {profile.email}. Cierra sesión
          y entra con el correo correcto.
        </p>
      ) : (
        <>
          <p className="mt-2 text-callout text-secondary-foreground">
            Te invitaron como {role}. Podrás ver y gestionar las citas desde el panel del negocio.
          </p>
          <AcceptInvitationButton token={token} />
        </>
      )}
    </div>
  );
}
