"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Option<T extends string> = { value: T; label: React.ReactNode; href?: string };

/** iOS-style segmented control. Works as links (href) or as controlled state. */
function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
  size = "md",
  ariaLabel,
}: {
  options: Option<T>[];
  value: T;
  onChange?: (value: T) => void;
  className?: string;
  size?: "sm" | "md";
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn("inline-flex max-w-full overflow-x-auto rounded-[11px] bg-fill p-[3px] [scrollbar-width:none]", className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        const cls = cn(
          "relative inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] font-medium whitespace-nowrap transition-all duration-150 focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none",
          size === "sm" ? "h-7 px-3 text-footnote" : "h-8 px-3.5 text-subhead",
          active
            ? "bg-surface text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)] dark:bg-fill-hover"
            : "text-secondary-foreground hover:text-foreground",
        );
        return o.href ? (
          <Link key={o.value} href={o.href} role="tab" aria-selected={active} className={cls} scroll={false}>
            {o.label}
          </Link>
        ) : (
          <button key={o.value} type="button" role="tab" aria-selected={active} className={cls} onClick={() => onChange?.(o.value)}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export { Segmented };
