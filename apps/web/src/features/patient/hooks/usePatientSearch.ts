"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { PatientListItem } from "@careprep/shared";

export function usePatientSearch(patients: PatientListItem[] | undefined) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    if (!patients) return [];
    if (!deferredQuery.trim()) return patients;

    const lower = deferredQuery.toLowerCase();
    return patients.filter(
      (p) =>
        p.firstName.toLowerCase().includes(lower) ||
        p.lastName.toLowerCase().includes(lower) ||
        p.room.toLowerCase().includes(lower) ||
        p.mrn.toLowerCase().includes(lower),
    );
  }, [deferredQuery, patients]);

  return { query, setQuery, filtered };
}
