import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton({ variant = "list" }: { variant?: "list" | "dashboard" | "form" }) {
  return (
    <div aria-busy aria-label="Cargando" className="animate-fade-in">
      <Skeleton className="mb-2 h-8 w-56" />
      <Skeleton className="mb-8 h-4 w-80 max-w-full" />
      {variant === "dashboard" && (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      )}
      {variant === "form" ? (
        <Skeleton className="h-[480px] rounded-2xl" />
      ) : (
        <div className="grid gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      )}
    </div>
  );
}
