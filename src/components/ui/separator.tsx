import { cn } from "@/lib/utils";

function Separator({ className, vertical, ...props }: React.ComponentProps<"div"> & { vertical?: boolean }) {
  return (
    <div
      role="separator"
      aria-orientation={vertical ? "vertical" : "horizontal"}
      className={cn("shrink-0 bg-border-subtle", vertical ? "w-px self-stretch" : "h-px w-full", className)}
      {...props}
    />
  );
}

export { Separator };
