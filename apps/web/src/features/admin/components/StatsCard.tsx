import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface StatsCardProps {
  label: string;
  value: string | number;
  trend?: "up" | "down" | "flat";
  trendLabel?: string;
  className?: string;
}

const trendStyles = {
  up: "text-[hsl(var(--success))]",
  down: "text-[hsl(var(--danger))]",
  flat: "text-[hsl(var(--muted-foreground))]",
} as const;

const trendArrows = {
  up: "\u2191",
  down: "\u2193",
  flat: "\u2192",
} as const;

export function StatsCard({ label, value, trend, trendLabel, className }: StatsCardProps) {
  return (
    <Card className={cn("min-h-[120px]", className)}>
      <CardContent className="p-6">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
          {label}
        </p>
        <p className="mt-3 font-heading text-4xl font-semibold text-[hsl(var(--foreground))]">
          {value}
        </p>
        {trend && (
          <p className={cn("mt-1 text-sm font-medium", trendStyles[trend])}>
            <span aria-hidden="true">{trendArrows[trend]}</span> {trendLabel ?? trend}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
