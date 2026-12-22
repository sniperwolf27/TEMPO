"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";

/** Custom from/to date range (business-local calendar dates). */
export function CustomRange({ basePath, from, to, max }: { basePath: string; from: string; to: string; max: string }) {
  const router = useRouter();
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  return (
    <form
      className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex sm:w-auto"
      onSubmit={(e) => {
        e.preventDefault();
        if (f && t && f <= t) router.push(`${basePath}?from=${f}&to=${t}`, { scroll: false });
      }}
    >
      <DateField aria-label="Desde" value={f} max={t || max} onChange={setF} className="min-w-0 sm:w-[10.5rem]" />
      <span className="text-muted-foreground">–</span>
      <DateField aria-label="Hasta" value={t} min={f} max={max} onChange={setT} className="min-w-0 sm:w-[10.5rem]" />
      <Button type="submit" size="sm" variant="secondary" disabled={!f || !t || f > t} className="col-span-3 sm:col-auto">Aplicar</Button>
    </form>
  );
}
