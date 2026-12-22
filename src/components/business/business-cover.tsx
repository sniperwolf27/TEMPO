import { cn, hueFor } from "@/lib/utils";

/** Fallback colour: the brand colour, else a hue derived from the name. */
function baseColor(name: string, color?: string | null) {
  return color || `hsl(${hueFor(name)} 42% 42%)`;
}

/**
 * Cover image. Without one, a soft gradient in the business's colour, so the
 * page looks deliberate rather than unfinished.
 */
export function BusinessCover({
  name,
  src,
  color,
  className,
}: {
  name: string;
  src?: string | null;
  /** Unused since the gradient replaced the category icon; kept for callers. */
  icon?: string | null;
  color?: string | null;
  className?: string;
}) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={cn("h-full w-full object-cover", className)} />;
  }
  const base = baseColor(name, color);
  return (
    <div
      aria-hidden
      className={cn("h-full w-full", className)}
      style={{
        background: `radial-gradient(120% 140% at 0% 0%, color-mix(in srgb, ${base} 55%, white) 0%, transparent 55%),
                     radial-gradient(90% 120% at 100% 100%, color-mix(in srgb, ${base} 70%, black) 0%, transparent 60%),
                     ${base}`,
      }}
    />
  );
}

export function BusinessLogo({
  name,
  src,
  size = "md",
  color,
  className,
}: {
  name: string;
  src?: string | null;
  color?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims = size === "lg" ? "size-20 rounded-[22px] text-title-2" : size === "sm" ? "size-9 rounded-xl text-subhead" : "size-12 rounded-2xl text-headline";
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={cn("shrink-0 bg-surface object-cover ring-1 ring-border-subtle", dims, className)} />;
  }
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
      className={cn("inline-flex shrink-0 items-center justify-center font-semibold text-white", dims, className)}
      style={{ background: baseColor(name, color), color: "#ffffff" }}
    >
      {letters}
    </span>
  );
}
