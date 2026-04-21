export type {
  AnswerType,
  ChecklistQuestion,
  ChecklistSection,
  ChecklistItem,
  ResponseValue,
  SessionResponses,
  GuardrailState,
  ReadinessState,
  GuardrailStatus,
  GuardrailFinding,
  GuardrailOverrideInfo,
  Session,
} from "@careprep/shared";

export type EhrStatus = "fresh" | "stale" | "failed";

export interface ChecklistHeaderProps {
  complaint: string;
  patientName: string;
  room: string;
  mrn: string;
  hasEmergency: boolean;
}

export interface ChecklistSectionProps {
  id: string;
  title: string;
  questions: ChecklistQuestionProps[];
}

export interface ChecklistQuestionProps {
  id: string;
  text: string;
  type: "text" | "number" | "boolean" | "select" | "multi-select";
  required: boolean;
  options?: string[];
  ehrValue?: string;
  ehrStatus?: EhrStatus;
  value: unknown;
  onChange: (questionId: string, value: unknown) => void;
}

export interface EmergencyBannerProps {
  visible: boolean;
  onAcknowledge: () => void;
}

export interface ReadinessStripProps {
  status: "READY" | "READY_WITH_WARNINGS" | "BLOCKED" | "OVERRIDE";
  score: number;
  maxScore: number;
  blockers: string[];
  warnings: string[];
  overrideReason?: string;
}
