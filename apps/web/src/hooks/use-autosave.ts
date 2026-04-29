"use client";

import { useEffect, useRef, useCallback } from "react";

/**
 * Trailing-edge debounced autosave.
 *
 * Calls `saveFn` after `delayMs` of inactivity following the last `data` change.
 * Skips if a save is already in flight.
 */
export function useAutosave(
  data: unknown,
  saveFn: () => Promise<void>,
  delayMs: number = 2000,
  enabled: boolean = true,
) {
  const lastSavedRef = useRef<string>("");
  const savingRef = useRef(false);
  const saveFnRef = useRef(saveFn);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep saveFn ref current without re-triggering the effect.
  useEffect(() => {
    saveFnRef.current = saveFn;
  }, [saveFn]);

  const save = useCallback(async () => {
    const serialized = JSON.stringify(data);

    // Nothing changed since last save — skip.
    if (serialized === lastSavedRef.current) return;

    // Another save is in flight — skip.
    if (savingRef.current) return;

    savingRef.current = true;
    try {
      await saveFnRef.current();
      lastSavedRef.current = serialized;
    } finally {
      savingRef.current = false;
    }
  }, [data]);

  // Trailing-edge debounce: restart timer on every data change
  useEffect(() => {
    if (!enabled) {
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void save().catch(() => undefined);
    }, delayMs);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [enabled, save, delayMs]);
}
