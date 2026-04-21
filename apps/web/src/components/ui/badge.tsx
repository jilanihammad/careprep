import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-3 py-1 text-[0.72rem] font-semibold uppercase tracking-[0.18em] transition-colors",
  {
    variants: {
      variant: {
        info: "border-[hsl(var(--primary)/0.18)] bg-[hsl(var(--primary-soft))] text-[hsl(var(--primary))]",
        success:
          "border-[hsl(var(--success)/0.2)] bg-emerald-100 bg-[hsl(var(--success)/0.12)] text-[hsl(var(--success))]",
        warning:
          "border-[hsl(var(--warning)/0.22)] bg-[hsl(var(--warning)/0.12)] text-[hsl(var(--warning))]",
        error:
          "border-[hsl(var(--danger)/0.2)] bg-[hsl(var(--danger)/0.12)] text-[hsl(var(--danger))]",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
