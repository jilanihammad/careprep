"use client";

import { useState, useEffect, useCallback } from "react";

/**
 * Tracks the browser's online / offline state.
 *
 * - `isOnline`   – current connectivity status.
 * - `wasOffline` – stays `true` for 3 s after coming back online so the
 *                  UI can show a "reconnected" notice before auto-dismissing.
 */
export function useConnectionStatus() {
  const [isOnline, setIsOnline] = useState(true);
  const [wasOffline, setWasOffline] = useState(false);
  const [hasHydrated, setHasHydrated] = useState(false);

  const handleOnline = useCallback(() => {
    setIsOnline(true);
    setWasOffline(true);
  }, []);

  const handleOffline = useCallback(() => {
    setIsOnline(false);
    setWasOffline(false);
  }, []);

  // Clear `wasOffline` 3 s after reconnecting.
  useEffect(() => {
    if (!wasOffline) return;

    const id = setTimeout(() => setWasOffline(false), 3_000);
    return () => clearTimeout(id);
  }, [wasOffline]);

  useEffect(() => {
    setHasHydrated(true);
    setIsOnline(window.navigator.onLine);
  }, []);

  useEffect(() => {
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [handleOnline, handleOffline]);

  return { isOnline, wasOffline, hasHydrated };
}
