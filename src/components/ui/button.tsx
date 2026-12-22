import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background-color,color,box-shadow,transform,opacity] duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed",
        secondary: "bg-fill text-foreground hover:bg-fill-hover",
        outline: "border border-border bg-surface text-foreground hover:bg-fill/60",
        ghost: "text-foreground hover:bg-fill",
        tinted: "bg-primary-tint text-primary hover:bg-primary-tint/70",
        destructive: "bg-destructive-solid text-white hover:opacity-90",
        "destructive-ghost": "text-destructive hover:bg-destructive-tint",
        link: "h-auto rounded-md px-0 text-primary hover:underline active:scale-100",
      },
      size: {
        sm: "h-8 px-3.5 text-subhead [&_svg]:size-3.5",
        md: "h-9 px-4 text-callout [&_svg]:size-4",
        lg: "h-11 px-6 text-body [&_svg]:size-[18px]",
        xl: "h-12 px-7 text-[1.0625rem] [&_svg]:size-5",
        icon: "size-9 [&_svg]:size-[18px]",
        "icon-sm": "size-8 [&_svg]:size-4",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ComponentProps<"button">, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

function Button({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 className="animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
