import { forwardRef } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center whitespace-nowrap rounded-full border text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "border-transparent bg-[linear-gradient(135deg,hsl(var(--primary)),hsl(var(--clinical)))] text-[hsl(var(--primary-foreground))] shadow-glow hover:-translate-y-0.5 hover:brightness-105",
        secondary:
          "border-transparent bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] hover:-translate-y-0.5 hover:bg-[hsl(var(--card-muted))]",
        destructive:
          "border-transparent bg-red-600 bg-[hsl(var(--danger))] text-white shadow-card hover:-translate-y-0.5 hover:brightness-110 focus-visible:ring-[hsl(var(--danger))]",
        outline:
          "border-[hsl(var(--border))] bg-[hsl(var(--card)/0.8)] text-[hsl(var(--foreground))] shadow-[0_1px_0_hsl(0_0%_100%/.55)_inset] hover:-translate-y-0.5 hover:border-[hsl(var(--border-strong))] hover:bg-[hsl(var(--card))]",
        ghost:
          "border-transparent bg-transparent text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]",
      },
      size: {
        sm: "h-9 px-3.5 text-xs",
        md: "h-11 px-5 py-2",
        lg: "h-12 px-6 text-base",
        icon: "h-11 w-11 rounded-2xl",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
