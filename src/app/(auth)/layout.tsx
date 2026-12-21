import Link from "next/link";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-16 items-center px-5 sm:px-8">
        <Logo />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-16 sm:items-center sm:pt-0">
        <div className="w-full max-w-[420px] animate-slide-up">{children}</div>
      </main>
      <footer className="px-5 pb-8 text-center text-footnote text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          Volver a Tempo
        </Link>
      </footer>
    </div>
  );
}
