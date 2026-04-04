import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { EmergencyBannerProps } from "../types/checklist.types";

export function EmergencyBanner({ visible, onAcknowledge }: EmergencyBannerProps) {
  if (!visible) return null;

  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-lg border border-red-300 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950/50"
    >
      <AlertTriangle className="h-6 w-6 shrink-0 text-red-600 dark:text-red-400" />
      <div className="flex-1">
        <p className="text-sm font-semibold text-red-800 dark:text-red-200">
          Emergency protocol triggered
        </p>
        <p className="text-sm text-red-700 dark:text-red-300">
          This patient has critical flags. Please review and acknowledge before proceeding.
        </p>
      </div>
      <Button
        variant="destructive"
        size="sm"
        onClick={onAcknowledge}
        className="min-h-[2.75rem] min-w-[2.75rem] shrink-0"
      >
        Acknowledge
      </Button>
    </div>
  );
}
