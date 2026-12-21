import { CategoryIcon } from "@/components/category-icon";
import { cn, hueFor } from "@/lib/utils";

/** Cover image with a calm, tinted fallback derived from the business name. */
export function BusinessCover({
  name,
  src,
  icon,
  className,
}: {
  name: string;
  src?: string | null;
  icon?: string | null;
  className?: string;
}) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={cn("h-full w-full object-cover", className)} />;
  }
  const hue = hueFor(name);
  return (
    <div
      aria-hidden
      className={cn("relative flex h-full w-full items-center justify-center overflow-hidden", className)}
      style={{ backgroundColor: `hsl(${hue} 45% 92%)` }}
    >
      <div className="absolute inset-0 hidden dark:block" style={{ backgroundColor: `hsl(${hue} 25% 16%)` }} />
      <CategoryIcon
        name={icon}
        className="relative size-14 opacity-80"
      />
    </div>
  );
}

export function BusinessLogo({
  name,
  src,
  size = "md",
  className,
}: {
  name: string;
  src?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims = size === "lg" ? "size-20 rounded-[22px] text-title-2" : size === "sm" ? "size-9 rounded-xl text-subhead" : "size-12 rounded-2xl text-headline";
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={cn("shrink-0 bg-surface object-cover ring-1 ring-border-subtle", dims, className)} />;
  }
  const hue = hueFor(name);
  const letters = name
    .split(/\s+/)
    .filter((w) => /^[\p{L}\p{N}]/u.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center bg-surface font-semibold ring-1 ring-border-subtle", dims, className)}
      style={{ color: `hsl(${hue} 55% 42%)` }}
    >
      {letters}
    </span>
  );
}
