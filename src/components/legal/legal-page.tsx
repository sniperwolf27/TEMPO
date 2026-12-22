import { Suspense } from "react";
import { connection } from "next/server";
import { getPlatformPublicSettings } from "@/lib/queries/public";

type Platform = { name: string; email: string };

/** Shared layout for the legal pages, with the platform name and contact from Admin → Configuración. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: (p: Platform) => React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <h1 className="text-large-title">{title}</h1>
      <p className="mt-2 text-subhead text-muted-foreground">Última actualización: {updated}</p>
      <div className="mt-8 grid gap-5 text-body text-secondary-foreground [&_h2]:mt-4 [&_h2]:text-title-3 [&_h2]:text-foreground [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-foreground [&_ul]:grid [&_ul]:gap-1.5">
        <Suspense fallback={null}>
          <WithSettings>{children}</WithSettings>
        </Suspense>
      </div>
    </article>
  );
}

async function WithSettings({ children }: { children: (p: Platform) => React.ReactNode }) {
  // Read at request time: the database is not reachable while building on Railway.
  await connection();
  const s = await getPlatformPublicSettings();
  return <>{children({ name: s.platform_name || "Tempo", email: s.support_email })}</>;
}
