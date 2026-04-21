import type { Session } from "@careprep/db";
import type { ReadinessResult } from "../../readiness/types/readiness.types.js";
import type {
  SummaryArtifact,
  SummaryAnsweredResponse,
  SummaryGenerationInput,
} from "../types/summary.types.js";
import type {
  AiFallbackReason,
  AiOutcome,
  SummaryContentSource,
  SummaryCommunicationDraft,
} from "@careprep/shared";

type SummarySession = Session & {
  patient: {
    nameEncrypted: string;
    roomNumber: string | null;
    mrn: string;
    dobEncrypted: string;
    allergiesEncrypted: string | null;
    codeStatusEncrypted: string | null;
  };
  complaintCategory: {
    code: string;
    label: string;
  };
};

interface ResponseAnswers {
  answers: Record<string, { value: unknown; answeredAt: string; skipped?: boolean }>;
}

interface ChecklistQuestionRef {
  id: string;
  text: string;
  required: boolean;
  sectionTitle: string;
}

const MAX_RESPONSES = 12;
const MAX_VITALS = 5;

export function buildSummaryGenerationInput(
  session: SummarySession,
  guardrails: ReadinessResult,
  recommendation: string | null,
): SummaryGenerationInput {
  const answers = ((session.responsesJson as ResponseAnswers | null) ?? { answers: {} }).answers;
  const checklistSections = ((session.checklistJson as {
    sections?: Array<{
      title: string;
      questions: Array<{ id: string; text: string; required: boolean }>;
    }>;
  } | null) ?? { sections: [] }).sections;

  const questions = new Map<string, ChecklistQuestionRef>();
  for (const section of checklistSections ?? []) {
    for (const question of section.questions ?? []) {
      questions.set(question.id, {
        id: question.id,
        text: question.text,
        required: question.required,
        sectionTitle: section.title,
      });
    }
  }

  const answeredResponses = Object.entries(answers)
    .filter(([, answer]) => isAnswered(answer))
    .map(([questionId, answer]) => {
      const question = questions.get(questionId);
      return {
        questionId,
        label: question?.text ?? humanizeQuestionId(questionId),
        section: question?.sectionTitle ?? "Assessment",
        value: formatAnswerValue(answer.value),
        required: question?.required ?? false,
      };
    })
    .slice(0, MAX_RESPONSES);

  const vitals = answeredResponses.filter((item) => isVitalFact(item)).slice(0, MAX_VITALS);
  const urgencySupportFacts = buildUrgencySupportFacts(session, guardrails, vitals, answeredResponses);

  return {
    sourceFacts: {
      patientName: decodePatientName(session.patient.nameEncrypted),
      patientRoom: session.patient.roomNumber ?? null,
      patientMrn: session.patient.mrn,
      chiefComplaint: session.chiefComplaintText,
      mode: session.mode,
      priority: session.priority,
      vitals,
      answeredResponses,
      urgencySupportFacts,
    },
    guardrails: {
      status: guardrails.status ?? "READY",
      missingCriticalData: guardrails.blockers ?? [],
      warnings: guardrails.warnings ?? [],
      overrideInfo: guardrails.overrideInfo,
      emergency: guardrails.emergency ?? { active: false, protocol: null },
    },
    promptContext: {
      complaint: session.chiefComplaintText,
      mode: session.mode,
      priority: session.priority,
      patient: {
        ageBand: deriveAgeBand(session.patient.dobEncrypted),
        codeStatus: decodeMaybePrefixed(session.patient.codeStatusEncrypted),
        allergiesSummary: decodeMaybePrefixed(session.patient.allergiesEncrypted),
      },
      vitals: vitals.map((item) => ({ label: item.label, value: item.value })),
      answeredResponses: answeredResponses.map((item) => ({
        label: item.label,
        section: item.section,
        value: item.value,
      })),
      urgencySupportFacts,
      missingCriticalData: (guardrails.blockers ?? []).map((item) => item.label),
      warnings: (guardrails.warnings ?? []).map((item) => item.label),
      clinicianRecommendation: normalizeRecommendation(recommendation),
    },
  };
}

export function buildDeterministicClinicalFallback(input: SummaryGenerationInput) {
  const keyFindings = input.sourceFacts.answeredResponses.slice(0, 4).map((item) => ({
    text: `${item.label}: ${item.value}`,
    source: "deterministic" as const,
  }));

  const urgencyRationale = input.sourceFacts.urgencySupportFacts.map((item) => ({
    text: item,
    source: "deterministic" as const,
  }));

  const narrativeLines = [
    `${input.sourceFacts.chiefComplaint}.`,
    keyFindings.length > 0
      ? `Captured findings include ${keyFindings
          .slice(0, 3)
          .map((item) => item.text.toLowerCase())
          .join("; ")}.`
      : "Checklist responses were reviewed and saved.",
    input.guardrails.missingCriticalData.length > 0
      ? `Missing critical data: ${input.guardrails.missingCriticalData.map((item) => item.label).join(", ")}.`
      : "No missing critical data remains.",
  ];

  return {
    keyFindings,
    urgencyRationale,
    conciseNarrative: {
      text: narrativeLines.join(" "),
      source: "template_fallback" as const,
    },
  };
}

export function buildFallbackSbar(
  input: SummaryGenerationInput,
  recommendation: string,
): SummaryCommunicationDraft {
  const sections = [
    {
      key: "situation",
      label: "Situation",
      text: `${input.sourceFacts.chiefComplaint}. Current priority is ${input.sourceFacts.priority.toLowerCase()}.`,
      source: "template_fallback" as const,
    },
    {
      key: "background",
      label: "Background",
      text:
        (input.sourceFacts.answeredResponses[0]
          ? `${input.sourceFacts.answeredResponses[0].label}: ${input.sourceFacts.answeredResponses[0].value}`
          : null) ??
        "Checklist responses and recent assessment details were reviewed.",
      source: "template_fallback" as const,
    },
    {
      key: "assessment",
      label: "Assessment",
      text:
        input.sourceFacts.vitals.length > 0
          ? input.sourceFacts.vitals.map((item) => `${item.label}: ${item.value}`).join("; ")
          : "Assessment findings were documented in the checklist.",
      source: "template_fallback" as const,
    },
    {
      key: "recommendation",
      label: "Recommendation",
      text: recommendation,
      source: getRecommendationSource(recommendation),
    },
  ];

  return {
    label: "SBAR",
    state: "fallback",
    segments: sections,
    text: sections.map((segment) => `${segment.label}: ${segment.text}`).join("\n"),
  };
}

export function buildFallbackMessageDraft(
  input: SummaryGenerationInput,
  recommendation: string,
): SummaryCommunicationDraft {
  const sections = [
    {
      key: "opening",
      label: "Opening",
      text: `Calling about ${input.sourceFacts.chiefComplaint.toLowerCase()} in a ${input.sourceFacts.mode.toLowerCase()} prep.`,
      source: "template_fallback" as const,
    },
    {
      key: "clinical-update",
      label: "Clinical update",
      text:
        (input.sourceFacts.answeredResponses[0]
          ? `${input.sourceFacts.answeredResponses[0].label}: ${input.sourceFacts.answeredResponses[0].value}`
          : null) ??
        "Current bedside findings were documented in the checklist.",
      source: "template_fallback" as const,
    },
    {
      key: "recommendation",
      label: "Recommendation",
      text: recommendation,
      source: getRecommendationSource(recommendation),
    },
  ];

  return {
    label: "Secure message",
    state: "fallback",
    segments: sections,
    text: sections.map((segment) => `${segment.label}: ${segment.text}`).join(" "),
  };
}

export function buildFallbackChartNote(
  input: SummaryGenerationInput,
  recommendation: string,
): SummaryCommunicationDraft {
  const sections = [
    {
      key: "subjective",
      label: "Subjective",
      text: input.sourceFacts.chiefComplaint,
      source: "template_fallback" as const,
    },
    {
      key: "objective",
      label: "Objective",
      text:
        input.sourceFacts.vitals.length > 0
          ? input.sourceFacts.vitals.map((item) => `${item.label}: ${item.value}`).join("; ")
          : "Assessment responses reviewed.",
      source: "template_fallback" as const,
    },
    {
      key: "assessment",
      label: "Assessment",
      text: input.sourceFacts.urgencySupportFacts[0] ?? "Provider communication requested.",
      source: "template_fallback" as const,
    },
    {
      key: "recommendation",
      label: "Recommendation",
      text: recommendation,
      source: getRecommendationSource(recommendation),
    },
  ];

  return {
    label: "Chart note",
    state: "fallback",
    segments: sections,
    text: sections.map((segment) => `${segment.label}: ${segment.text}`).join("\n"),
  };
}

export function buildLegacySummaryText(artifact: SummaryArtifact): string | null {
  if (!artifact.clinicalSynthesis) return null;
  return [
    artifact.clinicalSynthesis.conciseNarrative.text,
    artifact.clinicalSynthesis.keyFindings.items.length > 0
      ? `Key findings: ${artifact.clinicalSynthesis.keyFindings.items.map((item) => item.text).join("; ")}.`
      : null,
    artifact.guardrails.missingCriticalData.length > 0
      ? `Missing critical data: ${artifact.guardrails.missingCriticalData.map((item) => item.label).join(", ")}.`
      : null,
  ]
    .filter(Boolean)
    .join(" ");
}

export function buildLegacyHandoffText(artifact: SummaryArtifact): string | null {
  if (!artifact.communication) return null;
  return artifact.communication.sbar.text;
}

export function createEmptyArtifact(version: number): SummaryArtifact {
  return {
    sourceFacts: {
      patientName: null,
      patientRoom: null,
      patientMrn: null,
      chiefComplaint: "",
      mode: "RAPID",
      priority: "ROUTINE",
      vitals: [],
      answeredResponses: [],
      urgencySupportFacts: [],
    },
    guardrails: {
      status: "READY",
      missingCriticalData: [],
      warnings: [],
      emergency: { active: false, protocol: null },
    },
    clinicalSynthesis: null,
    communication: null,
    provenance: {
      artifactType: "clinical_synthesis",
      version,
      generatedAt: null,
      updatedAt: null,
      provider: null,
      model: null,
      promptId: null,
      promptVersion: null,
      providerState: null,
      latencyMs: null,
      promptTokens: null,
      completionTokens: null,
      totalTokens: null,
      cacheHit: false,
      outcome: "error",
      fallbackUsed: false,
      fallbackReason: null,
      artifactStates: {
        clinicalSynthesis: createArtifactState("clinical_synthesis", "omitted", "deterministic"),
        sbar: createArtifactState("sbar", "omitted", "deterministic"),
        messageDraft: createArtifactState("message_draft", "omitted", "deterministic"),
        chartNoteDraft: createArtifactState("chart_note_draft", "omitted", "deterministic"),
      },
    },
  };
}

export function createArtifactState<
  TArtifactType extends SummaryArtifact["provenance"]["artifactStates"][keyof SummaryArtifact["provenance"]["artifactStates"]]["artifactType"],
>(
  artifactType: TArtifactType,
  state: SummaryArtifact["provenance"]["artifactStates"][keyof SummaryArtifact["provenance"]["artifactStates"]]["state"],
  source: SummaryContentSource,
  outcome: AiOutcome = state === "generated" ? "success" : state === "fallback" ? "fallback" : "error",
  fallbackReason: AiFallbackReason | null = null,
) {
  return {
    artifactType,
    state,
    source,
    outcome,
    fallbackUsed: state === "fallback",
    fallbackReason,
  };
}

function buildUrgencySupportFacts(
  session: SummarySession,
  guardrails: ReadinessResult,
  vitals: SummaryAnsweredResponse[],
  answeredResponses: SummaryAnsweredResponse[],
): string[] {
  const facts = new Set<string>();
  facts.add(`Prep mode: ${session.mode}`);
  facts.add(`Call priority: ${session.priority}`);

  if (guardrails.emergency?.active && guardrails.emergency.protocol) {
    facts.add(`Emergency protocol active: ${guardrails.emergency.protocol}`);
  }
  if ((guardrails.blockers ?? []).length > 0) {
    facts.add(`Missing critical data: ${(guardrails.blockers ?? []).map((item) => item.label).join(", ")}`);
  }
  if ((guardrails.warnings ?? []).length > 0) {
    facts.add(`Recommended context still missing: ${(guardrails.warnings ?? []).map((item) => item.label).join(", ")}`);
  }
  for (const vital of vitals.slice(0, 2)) {
    facts.add(`${vital.label}: ${vital.value}`);
  }
  if (answeredResponses.length > 0) {
    facts.add(`Latest bedside context: ${answeredResponses[0]!.label}: ${answeredResponses[0]!.value}`);
  }

  return Array.from(facts);
}

function isAnswered(answer: { value: unknown; skipped?: boolean } | undefined): boolean {
  return (
    answer != null &&
    !answer.skipped &&
    answer.value !== null &&
    answer.value !== undefined &&
    answer.value !== "" &&
    !(Array.isArray(answer.value) && answer.value.length === 0)
  );
}

function formatAnswerValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function humanizeQuestionId(questionId: string): string {
  return questionId
    .split(/[_-]/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function isVitalFact(item: SummaryAnsweredResponse): boolean {
  const haystack = `${item.label} ${item.section} ${item.questionId}`.toLowerCase();
  return /(vital|bp|blood pressure|heart rate|hr|spo2|o2|temperature|temp|rr|resp)/.test(haystack);
}

function decodePatientName(raw: string): string | null {
  const decoded = decodeMaybePrefixed(raw);
  if (!decoded) return null;
  return decoded.includes("_") ? decoded.replace(/_/g, " ") : decoded;
}

function decodeMaybePrefixed(raw: string | null): string | null {
  if (!raw) return null;
  return raw.replace(/^enc:/, "");
}

function deriveAgeBand(rawDob: string): string | null {
  const decodedDob = decodeMaybePrefixed(rawDob);
  if (!decodedDob) return null;
  const dob = new Date(decodedDob);
  if (Number.isNaN(dob.getTime())) return null;
  const age = Math.max(0, Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000)));
  if (age < 65) return "<65";
  if (age < 75) return "65-74";
  if (age < 85) return "75-84";
  return "85+";
}

function normalizeRecommendation(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function getRecommendationSource(recommendation: string): SummaryContentSource {
  return recommendation === "Awaiting clinician recommendation."
    ? "template_fallback"
    : "clinician_authored";
}
