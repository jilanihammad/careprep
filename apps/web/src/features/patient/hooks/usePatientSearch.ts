"use client";

import { useState, useMemo } from "react";
import type { PatientListItem } from "@careprep/shared";

export function usePatientSearch(patients: PatientListItem[] | undefined) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    if (!patients) return [];
    if (!query.trim()) return patients;

    const lower = query.toLowerCase();
    return patients.filter(
      (p) =>
        p.firstName.toLowerCase().includes(lower) ||
        p.lastName.toLowerCase().includes(lower) ||
        p.room.toLowerCase().includes(lower) ||
        p.mrn.toLowerCase().includes(lower),
    );
  }, [patients, query]);

  return { query, setQuery, filtered };
}
