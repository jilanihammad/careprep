export type { Patient, PatientListItem } from "@careprep/shared";

/** Props for presentational patient components. */
export interface PatientCardProps {
  id: string;
  firstName: string;
  lastName: string;
  room: string;
  mrn: string;
  activeSessionId: string | null;
  openTaskCount?: number;
  overdueTaskCount?: number;
  onContinuePrep?: (sessionId: string) => void;
  onStartPrep?: (patientId: string) => void;
}

export interface PatientListProps {
  patients: PatientCardProps[];
  isLoading: boolean;
  onContinuePrep: (sessionId: string) => void;
  onStartPrep: (patientId: string) => void;
}

export interface PatientSearchProps {
  value: string;
  onChange: (value: string) => void;
}
