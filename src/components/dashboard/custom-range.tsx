"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Custom from/to date range (business-local calendar dates). */
export function CustomRange({ basePath, from, to, max }: { basePath: string; from: string; to: string; max: string }) {
  const router = useRouter();
  const [f, setF] = useState(from);
  const [t, setT] = useState(to);
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (f && t && f <= t) router.push(`${basePath}?from=${f}&to=${t}`, { scroll: false });
      }}
    >
      <Input type="date" aria-label="Desde" value={f} max={t || max} onChange={(e) => setF(e.target.value)} className="h-9 w-[9.5rem]" />
      <span className="text-muted-foreground">–</span>
      <Input type="date" aria-label="Hasta" value={t} min={f} max={max} onChange={(e) => setT(e.target.value)} className="h-9 w-[9.5rem]" />
      <Button type="submit" size="sm" variant="secondary" disabled={!f || !t || f > t}>Aplicar</Button>
    </form>
  );
}
