import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export interface AnalyticsWidgetProps {
  title: string;
  isLoading?: boolean;
  isError?: boolean;
  isEmpty?: boolean;
  className?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}

export function AnalyticsWidget({
  title,
  isLoading,
  isError,
  isEmpty,
  className,
  onRetry,
  children,
}: AnalyticsWidgetProps) {
  return (
    <Card className={cn("flex min-h-[200px] flex-col", className)}>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 items-center justify-center">
        {isLoading ? (
          <Spinner size="md" />
        ) : isError ? (
          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-red-600 dark:text-red-400">
              Failed to load data. Please try again.
            </p>
            {onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                Retry
              </Button>
            )}
          </div>
        ) : isEmpty ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            No data available for this period.
          </p>
        ) : (
          <div className="w-full">{children}</div>
        )}
      </CardContent>
    </Card>
  );
}
