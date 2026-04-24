"use client";

import { useConnectionStatus } from "@/hooks/use-connection-status";
import { Alert } from "@/components/ui/alert";

/**
 * Displays a banner when the user goes offline.
 * Auto-dismisses 3 s after connectivity is restored.
 */
export function ConnectionBanner() {
  const { isOnline, wasOffline, hasHydrated } = useConnectionStatus();

  if (!hasHydrated || (isOnline && !wasOffline)) return null;

  return (
    <div className="px-4 pt-2 tablet:px-0">
      <Alert variant={isOnline ? "success" : "warning"}>
        {isOnline
          ? "You are back online."
          : "You are offline. Changes will be saved when you reconnect."}
      </Alert>
    </div>
  );
}
