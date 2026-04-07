import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { EmergencyBannerProps } from "../types/checklist.types";

export function EmergencyBanner({ visible, onAcknowledge }: EmergencyBannerProps) {
  if (!visible) return null;

  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-xl border border-red-300 bg-red-50 p-4 shadow-sm dark:border-red-800 dark:bg-red-950/30"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 dark:bg-red-900/50">
        <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
      </div>
      <div className="flex-1">
        <p className="font-heading text-sm font-semibold text-red-800 dark:text-red-200">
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
        className="shrink-0"
      >
        Acknowledge
      </Button>
    </div>
  );
}
