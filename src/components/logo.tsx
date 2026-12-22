import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect width="32" height="32" rx="9" className="fill-foreground" />
      <circle cx="16" cy="16" r="8.5" fill="none" className="stroke-background" strokeWidth="2.2" />
      <path d="M16 11.2V16l3.2 2.2" fill="none" className="stroke-background" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 rounded-lg focus-ring", className)} aria-label="Inicio de Tempo">
      <LogoMark />
      <span className="text-[1.125rem] font-semibold tracking-tight">Tempo</span>
    </Link>
  );
}
