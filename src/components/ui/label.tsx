import * as React from "react";
import { cn } from "@/lib/utils";

function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label data-slot="label" className={cn("text-subhead font-medium text-foreground select-none", className)} {...props} />;
}

type FieldProps = {
  label?: React.ReactNode;
  htmlFor?: string;
  description?: React.ReactNode;
  error?: string | string[];
  className?: string;
  children: React.ReactNode;
  optional?: boolean;
};

/** Label + control + help/error text, wired for accessibility. */
function Field({ label, htmlFor, description, error, className, children, optional }: FieldProps) {
  const message = Array.isArray(error) ? error[0] : error;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      {label && (
        <Label htmlFor={htmlFor} className="flex items-baseline justify-between gap-2">
          <span>{label}</span>
          {optional && <span className="text-footnote font-normal text-muted-foreground">Optional</span>}
        </Label>
      )}
      {children}
      {message ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="text-footnote text-destructive">
          {message}
        </p>
      ) : description ? (
        <p className="text-footnote text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

export { Label, Field };
