export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <>
      <div className="rounded-3xl border border-border-subtle bg-surface p-6 shadow-card sm:p-8">
        <div className="mb-6 text-center">
          <h1 className="text-title-2">{title}</h1>
          {subtitle && <p className="mt-1.5 text-callout text-secondary-foreground">{subtitle}</p>}
        </div>
        {children}
      </div>
      {footer && <div className="mt-6 text-center text-callout text-secondary-foreground">{footer}</div>}
    </>
  );
}

export function FormAlert({ message, tone = "destructive" }: { message?: string | null; tone?: "destructive" | "success" }) {
  if (!message) return null;
  return (
    <div
      role={tone === "destructive" ? "alert" : "status"}
      className={
        tone === "destructive"
          ? "rounded-xl bg-destructive-tint px-3.5 py-2.5 text-callout text-destructive"
          : "rounded-xl bg-success-tint px-3.5 py-2.5 text-callout text-success"
      }
    >
      {message}
    </div>
  );
}
