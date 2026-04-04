"use client";

import { useEffect, useCallback } from "react";

/**
 * Warns users before navigating away when there are unsaved changes.
 *
 * - Adds a `beforeunload` listener when `isDirty` is true (browser tab close / refresh).
 * - Returns `confirmNavigation()` for in-app route-change blocking.
 */
export function useUnsavedChanges(isDirty: boolean) {
  useEffect(() => {
    if (!isDirty) return;

    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Legacy browsers require returnValue to be set.
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  /** Call before in-app navigation. Returns `true` if the user confirms leaving. */
  const confirmNavigation = useCallback((): boolean => {
    if (!isDirty) return true;
    return window.confirm("You have unsaved changes. Are you sure you want to leave?");
  }, [isDirty]);

  return { confirmNavigation };
}
