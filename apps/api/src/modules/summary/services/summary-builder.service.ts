import type { Session } from "@careprep/db";
import type { ReadinessResult } from "../../readiness/types/readiness.types.js";
import type {
  ClinicalSummaryPacket,
  SummaryArtifact,
  SummaryAnsweredResponse,
  SummaryGenerationInput,
} from "../types/summary.types.js";
import type {
  AiFallbackReason,
  AiOutcome,
  SummaryArtifactText,
  SummaryChartContext,
  SummaryCommunicationDraft,
  SummaryContentSource,
  SummaryDerivedContext,
  SummaryListBlock,
  SummaryListItem,
  SummaryMissingItem,
  SummarySectionAvailabilityState,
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

const MAX_RESPONSES = 14;
const MAX_VITALS = 5;
const MAX_SECTION_ITEMS = 4;
const AWAITING_RECOMMENDATION = "Request provider guidance on the current change in condition.";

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
        label: normalizeQuestionLabel(question?.text ?? humanizeQuestionId(questionId)),
        section: question?.sectionTitle ?? "Assessment",
        value: formatAnswerValue(answer.value),
        required: question?.required ?? false,
      };
    })
    .slice(0, MAX_RESPONSES);

  const vitals = answeredResponses.filter((item) => isVitalFact(item)).slice(0, MAX_VITALS);
  const derivedContext = buildSummaryDerivedContext(
    session,
    guardrails,
    answeredResponses,
  );
  const chartContext = buildChartContext(session);
  const fallbackDecisionNeeded = buildFallbackDecisionNeeded(
    session.complaintCategory.code,
    session.chiefComplaintText,
  );
  const sectionAvailability = {
    chartContext: resolveChartContextAvailability(chartContext),
    changedFromBaseline:
      (derivedContext.changedFromBaseline.items.length > 0
        ? "available"
        : "unavailable") as SummarySectionAvailabilityState,
    communication: "available" as const,
  };

  const urgencySupportFacts = [
    ...derivedContext.changedFromBaseline.items.map((item) => item.text),
    ...derivedContext.riskFactors.items.map((item) => item.text),
    ...derivedContext.missingCriticalData.items.map((item) => item.text),
    ...vitals.slice(0, 2).map((item) => `${item.label}: ${item.value}`),
  ].slice(0, MAX_SECTION_ITEMS);

  const sourceFacts = {
    patientName: decodePatientName(session.patient.nameEncrypted),
    patientRoom: session.patient.roomNumber ?? null,
    patientMrn: session.patient.mrn,
    chiefComplaint: session.chiefComplaintText,
    mode: session.mode,
    priority: session.priority,
    vitals,
    answeredResponses,
    urgencySupportFacts,
  };

  const summaryGuardrails = {
    status: guardrails.status ?? "READY",
    missingCriticalData: guardrails.blockers ?? [],
    warnings: guardrails.warnings ?? [],
    overrideInfo: guardrails.overrideInfo,
    emergency: guardrails.emergency ?? { active: false, protocol: null },
  };

  const packet: ClinicalSummaryPacket = {
    patient: {
      name: sourceFacts.patientName,
      room: sourceFacts.patientRoom,
      mrn: sourceFacts.patientMrn,
      ageBand: deriveAgeBand(session.patient.dobEncrypted),
      codeStatus: decodeMaybePrefixed(session.patient.codeStatusEncrypted),
      allergiesSummary: decodeMaybePrefixed(session.patient.allergiesEncrypted),
    },
    currentConcern: {
      complaint: session.chiefComplaintText,
      mode: session.mode,
      priority: session.priority,
      recommendation: normalizeRecommendation(recommendation),
      fallbackDecisionNeeded,
    },
    bedsideFacts: {
      vitals,
      answeredResponses,
    },
    chartContext,
    sectionAvailability,
  };

  return {
    sourceFacts,
    guardrails: summaryGuardrails,
    promptContext: {
      patient: packet.patient,
      currentConcern: packet.currentConcern,
      bedsideFacts: {
        vitals: vitals.map((item) => ({ label: item.label, value: item.value })),
        positives: derivedContext.keyPositives.items.map((item) => item.text),
        negatives: derivedContext.keyNegatives.items.map((item) => item.text),
        answeredResponses: answeredResponses.map((item) => ({
          label: item.label,
          section: item.section,
          value: item.value,
        })),
      },
      chartContext: {
        diagnoses: packet.chartContext.diagnoses.items.map((item) => item.text),
        medications: packet.chartContext.medications.items.map((item) => item.text),
        recentChanges: packet.chartContext.recentChanges.items.map((item) => item.text),
        recentEvents: packet.chartContext.recentEvents.items.map((item) => item.text),
        baseline: packet.chartContext.baseline.items.map((item) => item.text),
        trends: packet.chartContext.trends.items.map((item) => item.text),
      },
      derivedContext: {
        keyPositives: derivedContext.keyPositives.items.map((item) => item.text),
        keyNegatives: derivedContext.keyNegatives.items.map((item) => item.text),
        changedFromBaseline: derivedContext.changedFromBaseline.items.map((item) => item.text),
        riskFactors: derivedContext.riskFactors.items.map((item) => item.text),
        missingCriticalData: derivedContext.missingCriticalData.items.map((item) => item.text),
      },
      sectionAvailability,
    },
  };
}

export function buildSummaryDerivedContext(
  session: SummarySession,
  guardrails: ReadinessResult,
  answeredResponses: SummaryAnsweredResponse[],
): SummaryDerivedContext {
  const keyPositives: SummaryListItem[] = [];
  const keyNegatives: SummaryListItem[] = [];
  const changedFromBaseline: SummaryListItem[] = [];

  for (const item of answeredResponses) {
    const text = `${item.label}: ${item.value}`;
    if (isBaselineFact(item)) {
      changedFromBaseline.push({ text, source: "deterministic" });
      continue;
    }
    if (isNegativeValue(item.value)) {
      keyNegatives.push({ text, source: "deterministic" });
      continue;
    }
    keyPositives.push({ text, source: "deterministic" });
  }

  const riskFactors = buildRiskFactors(session, answeredResponses, guardrails);
  const missingCriticalData = buildMissingCriticalData(guardrails);

  return {
    keyPositives: compactListBlock(keyPositives),
    keyNegatives: compactListBlock(keyNegatives),
    changedFromBaseline: compactListBlock(changedFromBaseline),
    riskFactors: compactListBlock(riskFactors),
    missingCriticalData: {
      items: dedupeMissingItems(missingCriticalData).slice(0, MAX_SECTION_ITEMS),
      state: missingCriticalData.length > 0 ? "generated" : "omitted",
    },
  };
}

export function buildDeterministicClinicalFallback(input: SummaryGenerationInput) {
  const derivedContext = deriveContextFromPrompt(input);
  const decisionNeeded = buildDecisionNeededArtifact(input.promptContext.currentConcern);
  const providerBrief = buildDeterministicProviderBrief(
    input.sourceFacts.chiefComplaint,
    derivedContext,
    decisionNeeded.text,
  );

  return {
    providerBrief,
    decisionNeeded,
    keyFindings: derivedContext.keyPositives.items,
    urgencyRationale: [
      ...derivedContext.changedFromBaseline.items,
      ...derivedContext.riskFactors.items,
      ...derivedContext.missingCriticalData.items.map((item) => ({
        text: item.text,
        source: item.source,
      })),
    ].slice(0, MAX_SECTION_ITEMS),
  };
}

export function buildFallbackSbar(
  input: SummaryGenerationInput,
  recommendation: string,
): SummaryCommunicationDraft {
  const derivedContext = deriveContextFromPrompt(input);
  const sections = [
    {
      key: "situation",
      label: "Situation",
      text: `${input.sourceFacts.chiefComplaint}. ${firstOrDefault(
        derivedContext.changedFromBaseline.items.map((item) => item.text),
        firstOrDefault(
          derivedContext.keyPositives.items.map((item) => item.text),
          "Current bedside change was reviewed.",
        ),
      )}`,
      source: "template_fallback" as const,
    },
    {
      key: "background",
      label: "Background",
      text: firstOrDefault(
        [
          ...input.promptContext.chartContext.baseline,
          ...derivedContext.riskFactors.items.map((item) => item.text),
        ],
        "Relevant chart context was limited in this environment.",
      ),
      source: "template_fallback" as const,
    },
    {
      key: "assessment",
      label: "Assessment",
      text: firstOrDefault(
        [
          ...input.sourceFacts.vitals.map((item) => `${item.label}: ${item.value}`),
          ...derivedContext.keyNegatives.items.map((item) => item.text),
        ],
        "Assessment findings were documented in the checklist.",
      ),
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
  const derivedContext = deriveContextFromPrompt(input);
  const sections = [
    {
      key: "opening",
      label: "Opening",
      text: `${input.sourceFacts.patientName ?? "Resident"} has ${input.sourceFacts.chiefComplaint.toLowerCase()}.`,
      source: "template_fallback" as const,
    },
    {
      key: "clinical-update",
      label: "Clinical update",
      text: firstOrDefault(
        [
          ...derivedContext.changedFromBaseline.items.map((item) => item.text),
          ...derivedContext.keyPositives.items.map((item) => item.text),
          ...derivedContext.keyNegatives.items.map((item) => item.text),
        ],
        "Current bedside findings were documented in the checklist.",
      ),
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
  const derivedContext = deriveContextFromPrompt(input);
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
      text: firstOrDefault(
        [
          ...input.sourceFacts.vitals.map((item) => `${item.label}: ${item.value}`),
          ...derivedContext.keyPositives.items.map((item) => item.text),
        ],
        "Assessment responses reviewed.",
      ),
      source: "template_fallback" as const,
    },
    {
      key: "assessment",
      label: "Assessment",
      text: firstOrDefault(
        [
          ...derivedContext.changedFromBaseline.items.map((item) => item.text),
          ...derivedContext.riskFactors.items.map((item) => item.text),
        ],
        "Provider communication requested for the current change in condition.",
      ),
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
  const providerBrief = artifact.providerBrief?.text ?? artifact.clinicalSynthesis?.conciseNarrative.text;
  if (!providerBrief) return null;

  return [
    providerBrief,
    artifact.derivedContext?.keyPositives.items.length
      ? `Key findings: ${artifact.derivedContext.keyPositives.items.map((item) => item.text).join("; ")}.`
      : artifact.clinicalSynthesis?.keyFindings.items.length
        ? `Key findings: ${artifact.clinicalSynthesis.keyFindings.items.map((item) => item.text).join("; ")}.`
        : null,
    artifact.derivedContext?.missingCriticalData.items.length
      ? `Missing critical data: ${artifact.derivedContext.missingCriticalData.items.map((item) => item.text).join(", ")}.`
      : artifact.guardrails.missingCriticalData.length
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
    providerBrief: null,
    decisionNeeded: null,
    derivedContext: null,
    chartContext: null,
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

function deriveContextFromPrompt(input: SummaryGenerationInput): SummaryDerivedContext {
  return {
    keyPositives: {
      items: input.promptContext.derivedContext.keyPositives.map((text) => ({
        text,
        source: "deterministic",
      })),
      state: input.promptContext.derivedContext.keyPositives.length > 0 ? "generated" : "omitted",
    },
    keyNegatives: {
      items: input.promptContext.derivedContext.keyNegatives.map((text) => ({
        text,
        source: "deterministic",
      })),
      state: input.promptContext.derivedContext.keyNegatives.length > 0 ? "generated" : "omitted",
    },
    changedFromBaseline: {
      items: input.promptContext.derivedContext.changedFromBaseline.map((text) => ({
        text,
        source: "deterministic",
      })),
      state:
        input.promptContext.derivedContext.changedFromBaseline.length > 0 ? "generated" : "omitted",
    },
    riskFactors: {
      items: input.promptContext.derivedContext.riskFactors.map((text) => ({
        text,
        source: "deterministic",
      })),
      state: input.promptContext.derivedContext.riskFactors.length > 0 ? "generated" : "omitted",
    },
    missingCriticalData: {
      items: input.promptContext.derivedContext.missingCriticalData.map((text) => ({
        text,
        source: "deterministic",
        severity: "important",
      })),
      state: input.promptContext.derivedContext.missingCriticalData.length > 0 ? "generated" : "omitted",
    },
  };
}

function buildDeterministicProviderBrief(
  complaint: string,
  derivedContext: SummaryDerivedContext,
  decisionNeeded: string,
): SummaryArtifactText {
  const opening = `${complaint}.`;
  const bedside = firstOrDefault(
    [
      ...derivedContext.changedFromBaseline.items.map((item) => item.text),
      ...derivedContext.keyPositives.items.map((item) => item.text),
      ...derivedContext.keyNegatives.items.map((item) => item.text),
    ],
    "Current bedside findings were reviewed.",
  );
  const risk = firstOrDefault(
    [
      ...derivedContext.riskFactors.items.map((item) => item.text),
      ...derivedContext.missingCriticalData.items.map((item) => item.text),
    ],
    null,
  );
  const decisionSentence = decisionNeeded.endsWith(".") ? decisionNeeded : `${decisionNeeded}.`;
  const clinicalPicture = [bedside, risk]
    .filter((value): value is string => Boolean(value))
    .map((value) => (value.endsWith(".") ? value : `${value}.`))
    .join(" ");

  return {
    text: [opening, clinicalPicture, decisionSentence].filter(Boolean).join(" "),
    source: "template_fallback",
    state: "fallback",
  };
}

function buildDecisionNeededArtifact(currentConcern: ClinicalSummaryPacket["currentConcern"]): SummaryArtifactText {
  return {
    text: currentConcern.recommendation ?? currentConcern.fallbackDecisionNeeded,
    source: currentConcern.recommendation ? "clinician_authored" : "template_fallback",
    state: currentConcern.recommendation ? "generated" : "fallback",
  };
}

function buildChartContext(session: SummarySession): SummaryChartContext {
  const baselineItems: SummaryListItem[] = compactStrings([
    deriveAgeBand(session.patient.dobEncrypted)
      ? `Age band: ${deriveAgeBand(session.patient.dobEncrypted)}`
      : null,
    decodeMaybePrefixed(session.patient.codeStatusEncrypted)
      ? `Code status: ${decodeMaybePrefixed(session.patient.codeStatusEncrypted)}`
      : null,
    decodeMaybePrefixed(session.patient.allergiesEncrypted)
      ? `Allergies: ${decodeMaybePrefixed(session.patient.allergiesEncrypted)}`
      : null,
  ]).map((text) => ({ text, source: "deterministic" as const }));

  const unavailable = (note: string) => ({
    items: [] as SummaryListItem[],
    availability: "unavailable" as SummarySectionAvailabilityState,
    note,
  });

  return {
    diagnoses: unavailable("Diagnoses are not connected in this environment."),
    medications: unavailable("Medication data is not connected in this environment."),
    recentChanges: unavailable("Recent chart changes are not connected in this environment."),
    recentEvents: unavailable("Recent chart events are not connected in this environment."),
    baseline: {
      items: baselineItems,
      availability: baselineItems.length > 0 ? "available" : "unavailable",
      note:
        baselineItems.length > 0
          ? null
          : "Baseline chart context is not connected in this environment.",
    },
    trends: unavailable("Trend data is not connected in this environment."),
  };
}

function resolveChartContextAvailability(chartContext: SummaryChartContext): SummarySectionAvailabilityState {
  const anyAvailable = Object.values(chartContext).some((group) => group.availability === "available");
  return anyAvailable ? "available" : "unavailable";
}

function buildRiskFactors(
  session: SummarySession,
  answeredResponses: SummaryAnsweredResponse[],
  guardrails: ReadinessResult,
): SummaryListItem[] {
  const factors = new Set<string>();
  const complaintCode = session.complaintCategory.code;
  const ageBand = deriveAgeBand(session.patient.dobEncrypted);
  const answersText = answeredResponses.map((item) => `${item.label} ${item.value}`.toLowerCase());

  if (complaintCode === "FALL" && (ageBand === "75-84" || ageBand === "85+")) {
    factors.add("Advanced age increases injury risk after a fall.");
  }
  if (complaintCode === "FALL" && answersText.some((text) => /anticoag|blood thinner/.test(text))) {
    factors.add("Possible anticoagulation increases bleeding risk after the fall.");
  }
  if (complaintCode === "SHORTNESS_OF_BREATH" && answersText.some((text) => /oxygen|spo2|o2/.test(text))) {
    factors.add("Respiratory change appears to involve oxygen needs or saturation.");
  }
  if (complaintCode === "GI_CONCERN" && answersText.some((text) => /diarr|constipat|bowel|bloat/.test(text))) {
    factors.add("GI symptoms may require hydration and medication review.");
  }
  if (guardrails.emergency?.active && guardrails.emergency.protocol) {
    factors.add(`Emergency protocol active: ${guardrails.emergency.protocol}.`);
  }

  return Array.from(factors)
    .slice(0, MAX_SECTION_ITEMS)
    .map((text) => ({ text, source: "deterministic" as const }));
}

function buildMissingCriticalData(guardrails: ReadinessResult): SummaryMissingItem[] {
  const blockers = (guardrails.blockers ?? []).map((item) => ({
    text: item.label,
    source: "deterministic" as const,
    severity: "blocking" as const,
  }));
  const warnings = (guardrails.warnings ?? []).map((item) => ({
    text: item.label,
    source: "deterministic" as const,
    severity: "important" as const,
  }));
  return [...blockers, ...warnings];
}

function compactListBlock(items: SummaryListItem[]): SummaryListBlock {
  const deduped = dedupeListItems(items).slice(0, MAX_SECTION_ITEMS);
  return {
    items: deduped,
    state: deduped.length > 0 ? "generated" : "omitted",
  };
}

function dedupeListItems(items: SummaryListItem[]): SummaryListItem[] {
  const seen = new Set<string>();
  const deduped: SummaryListItem[] = [];
  for (const item of items) {
    const key = item.text.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }
  return deduped;
}

function dedupeMissingItems(items: SummaryMissingItem[]): SummaryMissingItem[] {
  const seen = new Set<string>();
  const deduped: SummaryMissingItem[] = [];
  for (const item of items) {
    const key = `${item.severity}:${item.text.trim().toLowerCase()}`;
    if (!item.text.trim() || seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }
  return deduped;
}

function buildFallbackDecisionNeeded(complaintCode: string, complaintText: string): string {
  switch (complaintCode) {
    case "SHORTNESS_OF_BREATH":
      return "Request provider guidance on respiratory escalation and next steps.";
    case "FALL":
      return "Request provider guidance on injury evaluation and monitoring after the fall.";
    case "GI_CONCERN":
      return "Request provider guidance on symptom management and next GI workup steps.";
    default:
      return `Request provider guidance on ${complaintText.toLowerCase()} and next steps.`;
  }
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
  if (value instanceof Date) return humanizeDate(value);
  const asString = String(value);
  if (looksLikeIsoDate(asString)) {
    const parsed = new Date(asString);
    if (!Number.isNaN(parsed.getTime())) return humanizeDate(parsed);
  }
  return asString;
}

function looksLikeIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value);
}

function humanizeDate(value: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}

function normalizeQuestionLabel(label: string): string {
  return label.replace(/\s+/g, " ").trim();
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

function isBaselineFact(item: SummaryAnsweredResponse): boolean {
  const haystack = `${item.label} ${item.section} ${item.questionId}`.toLowerCase();
  return /baseline|change|different than usual|usual/.test(haystack);
}

function isNegativeValue(value: string): boolean {
  return /^(no|denies|none|negative)$/i.test(value.trim());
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
  const age = Math.max(
    0,
    Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000)),
  );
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
  return recommendation === AWAITING_RECOMMENDATION
    ? "template_fallback"
    : "clinician_authored";
}

function firstOrDefault(values: Array<string | null | undefined>, fallback: string | null): string {
  for (const value of values) {
    if (value && value.trim()) return value.trim();
  }
  return fallback ?? "";
}

function compactStrings(values: Array<string | null | undefined>): string[] {
  return values.filter((value): value is string => Boolean(value?.trim()));
}
