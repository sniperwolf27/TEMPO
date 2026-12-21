import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div aria-hidden className={cn("animate-shimmer rounded-lg bg-fill", className)} {...props} />;
}

export { Skeleton };
