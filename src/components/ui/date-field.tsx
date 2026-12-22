"use client";

import { CalendarDays } from "lucide-react";
import { inputBase } from "@/components/ui/input";
import { format } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * A date shown in Spanish ("Lun 23 nov 2026") that opens the phone's native
 * date picker when tapped. The native input's own text follows the browser's
 * language (often "11/23/2026"), so it sits invisible on top. Value: yyyy-MM-dd.
 */
export function DateField({
  value,
  onChange,
  className,
  placeholder = "Elige una fecha",
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & { value: string; onChange: (value: string) => void; placeholder?: string }) {
  const label = /^\d{4}-\d{2}-\d{2}$/.test(value) ? format(new Date(`${value}T12:00:00`), "d MMM yyyy") : placeholder;
  return (
    <div className={cn("relative", className)}>
      <div aria-hidden className={cn(inputBase, "flex h-10 items-center gap-2 pr-3", !value && "text-muted-foreground")}>
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{label}</span>
      </div>
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* some browsers only allow it from certain gestures */
          }
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        {...props}
      />
    </div>
  );
}
