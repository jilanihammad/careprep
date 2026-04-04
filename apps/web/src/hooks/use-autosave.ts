"use client";

import { useEffect, useRef, useCallback } from "react";

/**
 * Periodically auto-saves data when it has changed.
 *
 * - Calls `saveFn` every `intervalMs` (default 30 s) when `data` differs from the last saved snapshot.
 * - Debounced: skips the interval tick if a save is already in progress.
 */
export function useAutosave(
  data: unknown,
  saveFn: () => Promise<void>,
  intervalMs: number = 30_000,
) {
  const lastSavedRef = useRef<string>("");
  const savingRef = useRef(false);
  const saveFnRef = useRef(saveFn);

  // Keep saveFn ref current without re-triggering the interval.
  useEffect(() => {
    saveFnRef.current = saveFn;
  }, [saveFn]);

  const save = useCallback(async () => {
    const serialized = JSON.stringify(data);

    // Nothing changed since last save — skip.
    if (serialized === lastSavedRef.current) return;

    // Another save is in flight — skip this tick.
    if (savingRef.current) return;

    savingRef.current = true;
    try {
      await saveFnRef.current();
      lastSavedRef.current = serialized;
    } finally {
      savingRef.current = false;
    }
  }, [data]);

  useEffect(() => {
    const id = setInterval(() => void save(), intervalMs);
    return () => clearInterval(id);
  }, [save, intervalMs]);
}
