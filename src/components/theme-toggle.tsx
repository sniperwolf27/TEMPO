"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Segmented } from "@/components/ui/segmented";

const subscribe = () => () => {};

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return (
    <Segmented
      ariaLabel="Apariencia"
      className={className}
      size="sm"
      value={mounted ? ((theme as "light" | "dark" | "system") ?? "system") : "system"}
      onChange={(v) => setTheme(v)}
      options={[
        { value: "light", label: <><Sun className="size-3.5" /> Claro</> },
        { value: "dark", label: <><Moon className="size-3.5" /> Oscuro</> },
        { value: "system", label: <><Monitor className="size-3.5" /> Auto</> },
      ]}
    />
  );
}
