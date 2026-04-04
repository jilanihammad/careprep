/** Core patient types shared between API and web. */

export interface Patient {
  id: string;
  facilityId: string;
  mrn: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  room: string;
  status: "active" | "discharged" | "transferred";
  admittedAt: string;
  createdAt: string;
  updatedAt: string;
}

/** Lightweight projection used in list views. */
export interface PatientListItem {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
  room: string;
  status: Patient["status"];
  activeSessionId: string | null;
}
