"use client";

import { Toaster as Sonner } from "sonner";
import { useTheme } from "next-themes";

export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={(resolvedTheme as "light" | "dark") ?? "light"}
      position="top-center"
      // Below the sticky header (64px) instead of covering it.
      offset={{ top: 72 }}
      mobileOffset={{ top: 68, left: 12, right: 12 }}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-2xl !border !border-border-subtle !bg-surface-raised !text-foreground !shadow-popover !font-sans !text-callout",
          description: "!text-secondary-foreground",
          actionButton: "!bg-primary !text-primary-foreground !rounded-full",
        },
      }}
    />
  );
}
