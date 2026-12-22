import { cn, hueFor, initials } from "@/lib/utils";

type AvatarProps = {
  name: string;
  src?: string | null;
  color?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  shape?: "circle" | "rounded";
  className?: string;
};

const sizes = {
  xs: "size-6 text-[10px]",
  sm: "size-8 text-caption",
  md: "size-10 text-subhead",
  lg: "size-14 text-headline",
  xl: "size-20 text-title-3",
};

/** Image avatar with a tasteful monogram fallback. */
function Avatar({ name, src, color, size = "md", shape = "circle", className }: AvatarProps) {
  const radius = shape === "circle" ? "rounded-full" : size === "xl" || size === "lg" ? "rounded-2xl" : "rounded-xl";
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        className={cn("shrink-0 bg-fill object-cover", sizes[size], radius, className)}
        loading="lazy"
      />
    );
  }
  const hue = hueFor(name);
  const style = color
    ? { backgroundColor: `${color}1f`, color }
    : { backgroundColor: `hsl(${hue} 70% 50% / 0.14)`, color: `hsl(${hue} 55% 42%)` };
  return (
    <span
      aria-hidden
      style={style}
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-semibold tracking-wide select-none dark:brightness-125",
        sizes[size],
        radius,
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export { Avatar };
