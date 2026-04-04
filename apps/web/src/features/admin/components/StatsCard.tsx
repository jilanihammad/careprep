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
  up: "text-green-600 dark:text-green-400",
  down: "text-red-600 dark:text-red-400",
  flat: "text-gray-500 dark:text-gray-400",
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
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</p>
        <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-gray-100">{value}</p>
        {trend && (
          <p className={cn("mt-1 text-sm font-medium", trendStyles[trend])}>
            <span aria-hidden="true">{trendArrows[trend]}</span> {trendLabel ?? trend}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
