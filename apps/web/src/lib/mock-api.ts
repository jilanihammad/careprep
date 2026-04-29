"use client";

import type { AnalyticsData } from "@/features/admin/types/admin.types";
import type { ComplaintCategory } from "@/features/checklist/hooks/useComplaintCategories";
import type { PatientListItem } from "@careprep/shared";
import type {
  ChecklistExtractionResult,
  ChecklistItem,
  FollowUpTask,
  ReadinessState,
  ResponseValue,
  Session,
  SummaryOutput,
} from "@careprep/shared";

const MOCK_FACILITY_ID = "00000000-0000-4000-a000-000000000001";
const MOCK_FACILITY_LOGIN_CODE = "1234";
const MOCK_DB_KEY = "careprep-local-preview-db-v1";

type MockUser = {
  id: string;
  email: string;
  password: string;
  role: "NURSE" | "CHARGE_NURSE" | "FACILITY_ADMIN" | "SUPER_ADMIN";
  name: string;
  facilityId: string;
  facilityName: string;
};

type MockDb = {
  users: MockUser[];
  patients: PatientListItem[];
  categories: ComplaintCategory[];
  sessions: Session[];
  summaries: SummaryOutput[];
  tasks: FollowUpTask[];
};

type MockResponse<T> = { status: number; body?: T };

const now = new Date();

function isoMinutesAgo(minutes: number) {
  return new Date(now.getTime() - minutes * 60_000).toISOString();
}

const BASE_CATEGORIES: ComplaintCategory[] = [
  { id: "cat-sob", label: "Shortness of Breath" },
  { id: "cat-fall", label: "Fall" },
  { id: "cat-fever", label: "Fever" },
  { id: "cat-pain", label: "Pain" },
  { id: "cat-med", label: "Medication Issue" },
  { id: "cat-other", label: "Other" },
];

function buildChecklist(complaint: string): ChecklistItem {
  return {
    version: 1,
    source: "deterministic",
    generatedAt: new Date().toISOString(),
    runtime: {
      artifactType: "checklist_augmentation",
      aiSuggestionsPresent: false,
      aiSuggestionCount: 0,
      outcome: "disabled",
      fallbackUsed: true,
      fallbackReason: "deterministic_only",
      provider: "deterministic",
      model: "mock-standard-questions",
      promptId: null,
      promptVersion: null,
      generatedAt: new Date().toISOString(),
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      providerState: "disabled",
      cacheHit: false,
    },
    sections: [
      {
        id: "situation",
        title: "Situation",
        questions: [
          {
            id: "onset",
            text: `When did ${complaint.toLowerCase()} begin?`,
            type: "text",
            required: true,
          },
          {
            id: "severity",
            text: "Current severity or urgency",
            type: "select",
            required: true,
            options: ["Routine", "Urgent", "STAT"],
          },
        ],
      },
      {
        id: "assessment",
        title: "Assessment",
        questions: [
          {
            id: "vitals",
            text: "Current vital sign concerns",
            type: "text",
            required: true,
            ehrValue: "BP 132/78, HR 94, Temp 99.1F, SpO2 94%",
          },
          {
            id: "safety",
            text: "Any immediate safety risk?",
            type: "boolean",
            required: true,
          },
        ],
      },
      {
        id: "recommendation",
        title: "Recommendation",
        questions: [
          {
            id: "ask",
            text: "What do you need from the provider?",
            type: "text",
            required: true,
          },
        ],
      },
    ],
  };
}

function readinessFor(checklist: ChecklistItem | null, responses: Record<string, ResponseValue>): ReadinessState {
  if (!checklist) {
    return { ready: false, score: 0, maxScore: 0, missingRequired: [], flags: [] };
  }

  const requiredQuestions = checklist.sections.flatMap((section) =>
    section.questions.filter((question) => question.required),
  );
  const answeredRequired = requiredQuestions.filter((question) => {
    const value = responses[question.id]?.value;
    return value !== undefined && value !== null && value !== "";
  });
  const missingRequired = requiredQuestions
    .filter((question) => !answeredRequired.some((answered) => answered.id === question.id))
    .map((question) => question.text);

  return {
    ready: missingRequired.length === 0,
    score: answeredRequired.length,
    maxScore: requiredQuestions.length,
    missingRequired,
    flags: missingRequired.length
      ? [{ type: "missing_required", message: "Required fields remain incomplete.", severity: "medium" }]
      : [],
  };
}

function createInitialDb(): MockDb {
  const users: MockUser[] = [
    {
      id: "user-nurse",
      email: "nurse@demo.careprep.dev",
      password: "CarePrep2026!",
      role: "NURSE",
      name: "Dana Reeves",
      facilityId: MOCK_FACILITY_ID,
      facilityName: "Sunrise Senior Living",
    },
    {
      id: "user-charge",
      email: "charge@demo.careprep.dev",
      password: "CarePrep2026!",
      role: "CHARGE_NURSE",
      name: "Marcus Chen",
      facilityId: MOCK_FACILITY_ID,
      facilityName: "Sunrise Senior Living",
    },
    {
      id: "user-admin",
      email: "admin@demo.careprep.dev",
      password: "CarePrep2026!",
      role: "FACILITY_ADMIN",
      name: "Priya Sharma",
      facilityId: MOCK_FACILITY_ID,
      facilityName: "Sunrise Senior Living",
    },
    {
      id: "user-super",
      email: "super@demo.careprep.dev",
      password: "CarePrep2026!",
      role: "SUPER_ADMIN",
      name: "Jordan Park",
      facilityId: MOCK_FACILITY_ID,
      facilityName: "Sunrise Senior Living",
    },
  ];

  const patients: PatientListItem[] = [
    {
      id: "patient-1",
      mrn: "MRN-10001",
      firstName: "Alice",
      lastName: "Johnson",
      room: "101A",
      status: "active",
      activeSessionId: "session-1",
    },
    {
      id: "patient-2",
      mrn: "MRN-10002",
      firstName: "Robert",
      lastName: "Smith",
      room: "102B",
      status: "active",
      activeSessionId: "session-2",
    },
    {
      id: "patient-3",
      mrn: "MRN-10003",
      firstName: "Maria",
      lastName: "Garcia",
      room: "103A",
      status: "active",
      activeSessionId: null,
    },
    {
      id: "patient-4",
      mrn: "MRN-10004",
      firstName: "James",
      lastName: "Williams",
      room: "104C",
      status: "active",
      activeSessionId: null,
    },
    {
      id: "patient-5",
      mrn: "MRN-10005",
      firstName: "Helen",
      lastName: "Brown",
      room: "105A",
      status: "active",
      activeSessionId: null,
    },
  ];

  const sessionOneChecklist = buildChecklist("Shortness of Breath");
  const sessionOneResponses: Record<string, ResponseValue> = {
    onset: { value: "Began after lunch with visible increased work of breathing.", answeredAt: isoMinutesAgo(25) },
    severity: { value: "Urgent", answeredAt: isoMinutesAgo(23) },
    vitals: { value: "BP 146/82, HR 102, Temp 99.2F, SpO2 91% on 2L", answeredAt: isoMinutesAgo(22) },
  };

  const sessionTwoChecklist = buildChecklist("Fall");
  const sessionTwoResponses: Record<string, ResponseValue> = {
    onset: { value: "Witnessed fall during transfer from bed to chair.", answeredAt: isoMinutesAgo(90) },
    severity: { value: "Routine", answeredAt: isoMinutesAgo(88) },
    vitals: { value: "No neuro changes. Mild left hip pain. Vitals stable.", answeredAt: isoMinutesAgo(85) },
    safety: { value: false, answeredAt: isoMinutesAgo(84) },
    ask: { value: "Request x-ray order and pain management guidance.", answeredAt: isoMinutesAgo(82) },
  };

  const sessionOne: Session = {
    id: "session-1",
    patientId: "patient-1",
    facilityId: MOCK_FACILITY_ID,
    userId: "user-nurse",
    complaintCategoryId: "cat-sob",
    chiefComplaintText: "Shortness of breath after afternoon therapy",
    status: "IN_PROGRESS",
    mode: "RAPID",
    priority: "URGENT",
    checklist: sessionOneChecklist,
    responses: { version: 1, answers: sessionOneResponses },
    readiness: readinessFor(sessionOneChecklist, sessionOneResponses),
    summaryText: null,
    handoffText: null,
    isEmergency: true,
    version: 1,
    createdAt: isoMinutesAgo(28),
    updatedAt: isoMinutesAgo(22),
    completedAt: null,
    patientName: "Alice Johnson",
    patientRoom: "101A",
    patientMrn: "MRN-10001",
  };

  const sessionTwo: Session = {
    id: "session-2",
    patientId: "patient-2",
    facilityId: MOCK_FACILITY_ID,
    userId: "user-charge",
    complaintCategoryId: "cat-fall",
    chiefComplaintText: "Unwitnessed fall with left hip pain",
    status: "COMPLETED",
    mode: "FULL",
    priority: "ROUTINE",
    checklist: sessionTwoChecklist,
    responses: { version: 1, answers: sessionTwoResponses },
    readiness: readinessFor(sessionTwoChecklist, sessionTwoResponses),
    summaryText:
      "Resident experienced an unwitnessed fall during transfer. Assessment is stable with mild left hip pain and no acute neuro changes. Recommendation is imaging and provider guidance.",
    handoffText:
      "Situation: fall with hip pain. Background: mobility decline. Assessment: stable vitals, pain localized. Recommendation: x-ray and pain plan.",
    version: 1,
    createdAt: isoMinutesAgo(92),
    updatedAt: isoMinutesAgo(80),
    completedAt: isoMinutesAgo(78),
    patientName: "Robert Smith",
    patientRoom: "102B",
    patientMrn: "MRN-10002",
  };

  const summaries: SummaryOutput[] = [
    buildReadySummary(
      sessionTwo,
      "Recommend x-ray order, scheduled pain reassessment, and temporary two-person assist.",
    ),
  ];

  return {
    users,
    patients,
    categories: BASE_CATEGORIES,
    sessions: [sessionOne, sessionTwo],
    summaries,
    tasks: [
      {
        id: "task-1",
        facilityId: MOCK_FACILITY_ID,
        patientId: "patient-2",
        patientName: "Robert Smith",
        patientRoom: "102B",
        sessionId: "session-2",
        title: "Recheck pain and mobility after provider plan",
        description: null,
        dueAt: isoMinutesAgo(20),
        priority: "URGENT",
        status: "OPEN",
        source: "PROVIDER_RESPONSE_SUGGESTION",
        sourceDetail: "Demo follow-up",
        createdByUserId: "user-charge",
        completedByUserId: null,
        canceledByUserId: null,
        completedAt: null,
        canceledAt: null,
        cancelReason: null,
        createdAt: isoMinutesAgo(75),
        updatedAt: isoMinutesAgo(75),
      },
    ],
  };
}

function getDb(): MockDb {
  const stored = window.sessionStorage.getItem(MOCK_DB_KEY);
  if (stored) {
    const parsed = JSON.parse(stored) as MockDb;
    return { ...parsed, tasks: parsed.tasks ?? [] };
  }

  const initial = createInitialDb();
  window.sessionStorage.setItem(MOCK_DB_KEY, JSON.stringify(initial));
  return initial;
}

function saveDb(db: MockDb) {
  window.sessionStorage.setItem(MOCK_DB_KEY, JSON.stringify(db));
}

function encodeToken(payload: Record<string, string>) {
  return `mock.${btoa(JSON.stringify(payload))}.sig`;
}

function decodeToken(token: string | undefined) {
  if (!token) return null;
  try {
    return JSON.parse(atob(token.split(".")[1] ?? "")) as Record<string, string>;
  } catch {
    return null;
  }
}

function createTokens(user: MockUser) {
  const accessToken = encodeToken({
    sub: user.id,
    role: user.role,
    fid: user.facilityId,
    fname: user.facilityName,
  });
  const refreshToken = encodeToken({
    sub: user.id,
    fid: user.facilityId,
    type: "refresh",
  });

  return { accessToken, refreshToken };
}

function normalizeFacilityIdentifier(facilityId: string) {
  return facilityId.trim() === MOCK_FACILITY_LOGIN_CODE ? MOCK_FACILITY_ID : facilityId.trim();
}

function buildGuardrails(session: Session): SummaryOutput["guardrails"] {
  const missingCriticalData =
    session.readiness?.missingRequired?.map((label) => ({
      code: "MISSING_REQUIRED_FIELD",
      message: `${label} is required before provider communication.`,
      label,
      section: "Checklist",
    })) ?? [];

  const warnings =
    session.readiness?.flags?.map((flag) => ({
      code: flag.type,
      message: flag.message,
      label: flag.message,
      section: "Recommended context",
    })) ?? [];

  return {
    status: missingCriticalData.length > 0 ? "BLOCKED" : warnings.length > 0 ? "READY_WITH_WARNINGS" : "READY",
    missingCriticalData,
    warnings,
    emergency: {
      active: Boolean(session.isEmergency),
      protocol: session.isEmergency ? "Call emergency services per facility policy." : null,
    },
  };
}

function buildSourceFacts(session: Session): SummaryOutput["sourceFacts"] {
  const answers = Object.entries(session.responses?.answers ?? {});
  const answeredResponses = answers
    .filter(([, answer]) => answer.value !== undefined && answer.value !== null && answer.value !== "")
    .map(([questionId, answer]) => ({
      label: questionId.replace(/[_-]/g, " "),
      value: String(answer.value),
      section: "Checklist",
      questionId,
    }));

  const vitals = answeredResponses.filter((item) => /vital|bp|hr|spo2|temp|oxygen/i.test(item.label));
  const urgencySupportFacts = [
    `Mode: ${session.mode}`,
    `Priority: ${session.priority}`,
    ...(vitals[0] ? [`${vitals[0].label}: ${vitals[0].value}`] : []),
  ];

  return {
    patientName: session.patientName ?? null,
    patientRoom: session.patientRoom ?? null,
    patientMrn: session.patientMrn ?? null,
    chiefComplaint: session.chiefComplaintText,
    mode: session.mode,
    priority: session.priority,
    vitals,
    answeredResponses,
    urgencySupportFacts,
  };
}

function createBaseSummary(
  session: Session,
  recommendation: string,
  state: SummaryOutput["state"],
): SummaryOutput {
  return {
    sessionId: session.id,
    state,
    sourceFacts: buildSourceFacts(session),
    guardrails: buildGuardrails(session),
    providerBrief: null,
    decisionNeeded: null,
    derivedContext: null,
    chartContext: null,
    clinicalSynthesis: null,
    communication: null,
    clinicianAuthored: {
      recommendation: recommendation || null,
      status: recommendation ? "provided" : "awaiting_clinician_recommendation",
      updatedAt: session.updatedAt,
      providerResponse: {
        text: null,
        status: "awaiting_provider_response",
        updatedAt: null,
        userId: null,
      },
    },
    provenance: {
      artifactType: "clinical_synthesis",
      version: 0,
      generatedAt: null,
      updatedAt: session.updatedAt,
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
      outcome: state === "GENERATION_BLOCKED" ? "blocked" : "error",
      fallbackUsed: false,
      fallbackReason: null,
      artifactStates: {
        clinicalSynthesis: {
          artifactType: "clinical_synthesis",
          state: "omitted",
          source: "deterministic",
          outcome: state === "GENERATION_BLOCKED" ? "blocked" : "error",
          fallbackUsed: false,
          fallbackReason: null,
        },
        sbar: {
          artifactType: "sbar",
          state: "omitted",
          source: "deterministic",
          outcome: state === "GENERATION_BLOCKED" ? "blocked" : "error",
          fallbackUsed: false,
          fallbackReason: null,
        },
        messageDraft: {
          artifactType: "message_draft",
          state: "omitted",
          source: "deterministic",
          outcome: state === "GENERATION_BLOCKED" ? "blocked" : "error",
          fallbackUsed: false,
          fallbackReason: null,
        },
        chartNoteDraft: {
          artifactType: "chart_note_draft",
          state: "omitted",
          source: "deterministic",
          outcome: state === "GENERATION_BLOCKED" ? "blocked" : "error",
          fallbackUsed: false,
          fallbackReason: null,
        },
      },
    },
    legacy: {
      summaryText: session.summaryText,
      handoffText: session.handoffText,
    },
  };
}

function buildReadySummary(session: Session, recommendation: string): SummaryOutput {
  const generatedAt = new Date().toISOString();
  const recommendationText = recommendation || "Awaiting clinician recommendation.";
  const clinicalUpdate =
    typeof session.responses?.answers.vitals?.value === "string"
      ? String(session.responses.answers.vitals.value)
      : "Assessment details were reviewed during the checklist.";
  const changeFromBaseline =
    typeof session.responses?.answers.baseline?.value === "string"
      ? String(session.responses.answers.baseline.value)
      : `New concern reported: ${session.chiefComplaintText.toLowerCase()}.`;
  const providerBriefText =
    session.summaryText ??
    `${session.patientName ?? "Resident"} is being reviewed for ${session.chiefComplaintText.toLowerCase()}. ${changeFromBaseline} Decision needed: ${recommendationText}`;

  return {
    ...createBaseSummary(session, recommendation, "READY"),
    providerBrief: {
      text: providerBriefText,
      source: "ai_generated",
      state: "generated",
    },
    decisionNeeded: {
      text: recommendationText,
      source: recommendation ? "clinician_authored" : "template_fallback",
      state: recommendation ? "generated" : "fallback",
    },
    derivedContext: {
      keyPositives: {
        state: "generated",
        items: [
          {
            text: clinicalUpdate,
            source: "deterministic",
          },
        ],
      },
      keyNegatives: {
        state: "generated",
        items: [],
      },
      changedFromBaseline: {
        state: "generated",
        items: [
          {
            text: changeFromBaseline,
            source: "deterministic",
          },
        ],
      },
      riskFactors: {
        state: "generated",
        items: buildSourceFacts(session)
          .urgencySupportFacts
          .filter((text) => !/^Priority:/i.test(text))
          .map((text) => ({
            text,
            source: "deterministic" as const,
          })),
      },
      missingCriticalData: {
        state: "omitted",
        items: [],
      },
    },
    chartContext: {
      diagnoses: { items: [], availability: "unavailable", note: "EHR context is not connected in local preview mode." },
      medications: { items: [], availability: "unavailable", note: "Medication context appears here after EHR integration." },
      recentChanges: { items: [], availability: "unavailable", note: "Recent orders and chart changes are not available in preview mode." },
      recentEvents: { items: [], availability: "unavailable", note: "Recent encounters are not available in preview mode." },
      baseline: {
        items: [
          {
            text: `${session.patientName ?? "Resident"} is in room ${session.patientRoom ?? "--"}.`,
            source: "deterministic",
          },
        ],
        availability: "available",
        note: null,
      },
      trends: { items: [], availability: "unavailable", note: "Trend data will populate here once linked chart feeds are available." },
    },
    clinicalSynthesis: {
      keyFindings: {
        state: "generated",
        items: [
          {
            text: `${session.patientName ?? "Resident"} is being reviewed for ${session.chiefComplaintText.toLowerCase()}.`,
            source: "ai_generated",
          },
          { text: clinicalUpdate, source: "ai_generated" },
        ],
      },
      urgencyRationale: {
        state: "generated",
        items: buildSourceFacts(session).urgencySupportFacts.map((text) => ({
          text,
          source: "deterministic",
        })),
      },
      conciseNarrative: {
        text: providerBriefText,
        source: "ai_generated",
      },
    },
    communication: {
      sbar: {
        label: "SBAR",
        state: "generated",
        segments: [
          {
            key: "situation",
            label: "Situation",
            text: `${session.patientName ?? "The resident"} has ${session.chiefComplaintText.toLowerCase()}.`,
            source: "ai_generated",
          },
          {
            key: "background",
            label: "Background",
            text: `${session.patientName ?? "The resident"} is in room ${session.patientRoom ?? "--"} and the team completed a ${session.mode.toLowerCase()} prep workflow.`,
            source: "ai_generated",
          },
          {
            key: "assessment",
            label: "Assessment",
            text: clinicalUpdate,
            source: "ai_generated",
          },
          {
            key: "recommendation",
            label: "Recommendation",
            text: recommendationText,
            source: recommendation ? "clinician_authored" : "template_fallback",
          },
        ],
        text: [
          `Situation: ${session.patientName ?? "The resident"} has ${session.chiefComplaintText.toLowerCase()}.`,
          `Background: ${session.patientName ?? "The resident"} is in room ${session.patientRoom ?? "--"} and the team completed a ${session.mode.toLowerCase()} prep workflow.`,
          `Assessment: ${clinicalUpdate}`,
          `Recommendation: ${recommendationText}`,
        ].join("\n"),
      },
      messageDraft: {
        label: "Secure message",
        state: "generated",
        segments: [
          {
            key: "opening",
            label: "Opening",
            text: `Requesting provider review for ${session.chiefComplaintText.toLowerCase()}.`,
            source: "ai_generated",
          },
          {
            key: "clinical-update",
            label: "Clinical update",
            text: clinicalUpdate,
            source: "ai_generated",
          },
          {
            key: "recommendation",
            label: "Recommendation",
            text: recommendationText,
            source: recommendation ? "clinician_authored" : "template_fallback",
          },
        ],
        text: `Opening: Requesting provider review for ${session.chiefComplaintText.toLowerCase()}. Clinical update: ${clinicalUpdate} Recommendation: ${recommendationText}`,
      },
      chartNoteDraft: {
        label: "Chart note",
        state: "generated",
        segments: [
          {
            key: "subjective",
            label: "Subjective",
            text: session.chiefComplaintText,
            source: "ai_generated",
          },
          {
            key: "objective",
            label: "Objective",
            text: clinicalUpdate,
            source: "ai_generated",
          },
          {
            key: "assessment",
            label: "Assessment",
            text: session.summaryText ?? "Provider communication requested for the current change in condition.",
            source: "ai_generated",
          },
          {
            key: "recommendation",
            label: "Recommendation",
            text: recommendationText,
            source: recommendation ? "clinician_authored" : "template_fallback",
          },
        ],
        text: `Subjective: ${session.chiefComplaintText}\nObjective: ${clinicalUpdate}\nAssessment: ${session.summaryText ?? "Provider communication requested for the current change in condition."}\nRecommendation: ${recommendationText}`,
      },
    },
    provenance: {
      artifactType: "clinical_synthesis",
      version: 1,
      generatedAt,
      updatedAt: generatedAt,
      provider: "mock",
      model: "mock-local-preview",
      promptId: "generate-summary",
      promptVersion: 1,
      providerState: "available",
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cacheHit: false,
      outcome: "success",
      fallbackUsed: false,
      fallbackReason: null,
      artifactStates: {
        clinicalSynthesis: {
          artifactType: "clinical_synthesis",
          state: "generated",
          source: "ai_generated",
          outcome: "success",
          fallbackUsed: false,
          fallbackReason: null,
        },
        sbar: {
          artifactType: "sbar",
          state: "generated",
          source: "ai_generated",
          outcome: "success",
          fallbackUsed: false,
          fallbackReason: null,
        },
        messageDraft: {
          artifactType: "message_draft",
          state: "generated",
          source: "ai_generated",
          outcome: "success",
          fallbackUsed: false,
          fallbackReason: null,
        },
        chartNoteDraft: {
          artifactType: "chart_note_draft",
          state: "generated",
          source: "ai_generated",
          outcome: "success",
          fallbackUsed: false,
          fallbackReason: null,
        },
      },
    },
    legacy: {
      summaryText: providerBriefText,
      handoffText: [
        `Situation: ${session.patientName ?? "The resident"} has ${session.chiefComplaintText.toLowerCase()}.`,
        `Background: ${session.patientName ?? "The resident"} is in room ${session.patientRoom ?? "--"} and the team completed a ${session.mode.toLowerCase()} prep workflow.`,
        `Assessment: ${clinicalUpdate}`,
        `Recommendation: ${recommendationText}`,
      ].join("\n"),
    },
  };
}

function enrichSession(session: Session, db: MockDb) {
  const patient = db.patients.find((item) => item.id === session.patientId);
  return {
    ...session,
    patientName: patient ? `${patient.firstName} ${patient.lastName}` : session.patientName,
    patientRoom: patient?.room ?? session.patientRoom,
    patientMrn: patient?.mrn ?? session.patientMrn,
  };
}

function shouldUseMockApi(path: string) {
  if (typeof window === "undefined") return false;
  const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
  return isLocal && path.startsWith("/api/v1/");
}

function parseJson(init: RequestInit | undefined) {
  if (!init?.body || typeof init.body !== "string") return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function statusFilterMatches(session: Session, status: string | null) {
  if (!status) return true;
  if (status === "active") return session.status === "IN_PROGRESS" || session.status === "READY";
  if (status === "completed") return session.status === "COMPLETED";
  return session.status === status;
}

export async function handleMockApi<T>(path: string, init?: RequestInit): Promise<MockResponse<T> | null> {
  if (!shouldUseMockApi(path)) return null;

  const url = new URL(path, "http://localhost");
  const db = getDb();
  const method = (init?.method ?? "GET").toUpperCase();
  const body = parseJson(init);

  if (method === "POST" && url.pathname === "/api/v1/auth/login") {
    const email = String(body.email ?? "");
    const password = String(body.password ?? "");
    const facilityId = normalizeFacilityIdentifier(String(body.facilityId ?? ""));
    const user = db.users.find(
      (item) => item.email === email && item.password === password && item.facilityId === facilityId,
    );

    if (!user) {
      return { status: 401, body: { message: "Invalid demo credentials for local preview." } as T };
    }

    return { status: 200, body: createTokens(user) as T };
  }

  if (method === "POST" && url.pathname === "/api/v1/auth/refresh") {
    const refreshToken = String(body.refreshToken ?? "");
    const payload = decodeToken(refreshToken);
    const user = db.users.find((item) => item.id === payload?.sub);
    if (!user) {
      return { status: 401, body: { message: "Refresh token invalid." } as T };
    }
    return { status: 200, body: createTokens(user) as T };
  }

  if (method === "POST" && url.pathname === "/api/v1/auth/logout") {
    return { status: 204 };
  }

  if (method === "GET" && url.pathname === `/api/v1/facilities/${MOCK_FACILITY_ID}/patients`) {
    return {
      status: 200,
      body: { patients: db.patients, nextCursor: null, total: db.patients.length } as T,
    };
  }

  const createPatientMatch = url.pathname.match(/^\/api\/v1\/facilities\/([^/]+)\/patients$/);
  if (method === "POST" && createPatientMatch) {
    const facilityId = createPatientMatch[1];
    if (facilityId !== MOCK_FACILITY_ID) {
      return { status: 403, body: { message: "Facility access denied." } as T };
    }

    const name = String(body.name ?? "").trim();
    const mrn = String(body.mrn ?? "").trim();
    const dob = String(body.dob ?? "").trim();
    const roomNumber = String(body.roomNumber ?? "").trim();

    if (!name || !mrn || !dob) {
      return { status: 400, body: { message: "Name, MRN, and DOB are required." } as T };
    }

    const nameParts = name.split(/\s+/);
    const firstName = nameParts[0] ?? "";
    const lastName = nameParts.slice(1).join(" ");

    db.patients.unshift({
      id: crypto.randomUUID(),
      mrn,
      firstName,
      lastName,
      room: roomNumber,
      status: "active",
      activeSessionId: null,
    });

    saveDb(db);
    return { status: 201, body: { ok: true } as T };
  }

  if (method === "GET" && url.pathname === "/api/v1/question-bank/categories") {
    return { status: 200, body: db.categories as T };
  }

  if (method === "GET" && url.pathname === "/api/v1/sessions") {
    const status = url.searchParams.get("status");
    const patientId = url.searchParams.get("patientId");
    const sessions = db.sessions
      .filter((session) => statusFilterMatches(session, status))
      .filter((session) => (patientId ? session.patientId === patientId : true))
      .map((session) => enrichSession(session, db));

    return { status: 200, body: sessions as T };
  }

  const sessionIdMatch = url.pathname.match(/^\/api\/v1\/sessions\/([^/]+)$/);
  if (method === "GET" && sessionIdMatch) {
    const session = db.sessions.find((item) => item.id === sessionIdMatch[1]);
    if (!session) return { status: 404, body: { message: "Session not found." } as T };
    return { status: 200, body: enrichSession(session, db) as T };
  }

  if (method === "POST" && url.pathname === "/api/v1/sessions") {
    const patientId = String(body.patientId ?? "");
    const patient = db.patients.find((item) => item.id === patientId);
    if (!patient) return { status: 404, body: { message: "Patient not found." } as T };

    const session: Session = {
      id: `session-${crypto.randomUUID()}`,
      patientId,
      facilityId: MOCK_FACILITY_ID,
      userId: "user-nurse",
      complaintCategoryId: "",
      chiefComplaintText: String(body.chiefComplaintText ?? "General assessment"),
      status: "IN_PROGRESS",
      mode: body.mode === "FULL" ? "FULL" : "RAPID",
      priority: "ROUTINE",
      checklist: null,
      responses: { version: 1, answers: {} },
      readiness: { ready: false, score: 0, maxScore: 0, missingRequired: [], flags: [] },
      summaryText: null,
      handoffText: null,
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      completedAt: null,
      patientName: `${patient.firstName} ${patient.lastName}`,
      patientRoom: patient.room,
      patientMrn: patient.mrn,
    };

    db.sessions.unshift(session);
    saveDb(db);
    return { status: 200, body: session as T };
  }

  const selectComplaintMatch = url.pathname.match(/^\/api\/v1\/sessions\/([^/]+)\/select-complaint$/);
  if (method === "POST" && selectComplaintMatch) {
    const session = db.sessions.find((item) => item.id === selectComplaintMatch[1]);
    if (!session) return { status: 404, body: { message: "Session not found." } as T };

    const categoryId = String(body.complaintCategoryId ?? "");
    const category = db.categories.find((item) => item.id === categoryId);
    const chiefComplaintText = String(body.chiefComplaintText ?? "").trim();
    session.complaintCategoryId = categoryId;
    session.chiefComplaintText =
      chiefComplaintText || category?.label || session.chiefComplaintText;
    session.checklist = buildChecklist(category?.label ?? "General Assessment");
    session.responses = { version: 1, answers: {} };
    session.readiness = readinessFor(session.checklist, {});
    session.summaryText = null;
    session.handoffText = null;
    session.updatedAt = new Date().toISOString();

    const patient = db.patients.find((item) => item.id === session.patientId);
    if (patient) {
      patient.activeSessionId = session.id;
    }

    saveDb(db);
    return { status: 200, body: enrichSession(session, db) as T };
  }

  const responsesMatch = url.pathname.match(/^\/api\/v1\/sessions\/([^/]+)\/responses$/);
  if ((method === "PUT" || method === "POST") && responsesMatch) {
    const session = db.sessions.find((item) => item.id === responsesMatch[1]);
    if (!session) return { status: 404, body: { message: "Session not found." } as T };

    const answers = (body.answers ?? {}) as Record<string, ResponseValue>;
    session.responses = { version: 1, answers };
    session.readiness = readinessFor(session.checklist, answers);
    session.status = session.readiness.ready ? "READY" : "IN_PROGRESS";
    session.updatedAt = new Date().toISOString();
    saveDb(db);
    return { status: 200, body: enrichSession(session, db) as T };
  }

  const extractMatch = url.pathname.match(/^\/api\/v1\/sessions\/([^/]+)\/extract-responses$/);
  if (method === "POST" && extractMatch) {
    const session = db.sessions.find((item) => item.id === extractMatch[1]);
    if (!session?.checklist) return { status: 404, body: { message: "Session not found." } as T };
    const transcript = String(body.transcript ?? "");
    const suggestions: ChecklistExtractionResult["suggestions"] = session.checklist.sections
      .flatMap((section) =>
        section.questions.flatMap((question) => {
          const words = question.text.toLowerCase().split(/\W+/).filter((word) => word.length > 4);
          if (!words.some((word) => transcript.toLowerCase().includes(word))) return [];
          const value =
            question.type === "boolean"
              ? !/\b(no|denies|without)\b/i.test(transcript)
              : question.type === "number"
                ? Number(transcript.match(/\d+(?:\.\d+)?/)?.[0] ?? 0)
                : transcript.slice(0, 160);
          return [
            {
              id: `${question.id}:mock`,
              questionId: question.id,
              questionText: question.text,
              sectionTitle: section.title,
              answerType: question.type,
              proposedValue: value,
              displayValue: typeof value === "boolean" ? (value ? "Yes" : "No") : String(value),
              confidence: 0.72,
              reviewStatus: session.responses?.answers[question.id] ? "conflict" : "ready",
              sourceSpan: transcript.slice(0, 180),
              rationale: "Local preview matched note text to this checklist question.",
              validationError: null,
              replacesExisting: Boolean(session.responses?.answers[question.id]),
              existingValue: session.responses?.answers[question.id]?.value ?? null,
              defaultSelected: !session.responses?.answers[question.id],
            } satisfies ChecklistExtractionResult["suggestions"][number],
          ];
        }),
      );
    return {
      status: 200,
      body: {
        sessionId: session.id,
        extractedAt: new Date().toISOString(),
        providerState: "deterministic",
        suggestions,
        unmappedFacts: suggestions.length ? [] : [transcript.slice(0, 180)],
      } as T,
    };
  }

  const summaryMatch = url.pathname.match(/^\/api\/v1\/sessions\/([^/]+)\/summary$/);
  if (method === "GET" && summaryMatch) {
    const session = db.sessions.find((item) => item.id === summaryMatch[1]);
    if (!session) return { status: 404, body: { message: "Summary not found." } as T };

    let summary = db.summaries.find((item) => item.sessionId === session.id);
    if (!summary) {
      const enriched = enrichSession(session, db);
      const recommendation = "";
      const nextState =
        (enriched.readiness?.missingRequired?.length ?? 0) > 0 ? "GENERATION_BLOCKED" : "NO_ARTIFACT";
      summary = createBaseSummary(enriched, recommendation, nextState);
    }
    return { status: 200, body: summary as T };
  }

  const generateSummaryMatch = url.pathname.match(/^\/api\/v1\/sessions\/([^/]+)\/generate-summary$/);
  if (method === "POST" && generateSummaryMatch) {
    const session = db.sessions.find((item) => item.id === generateSummaryMatch[1]);
    if (!session) return { status: 404, body: { message: "Session not found." } as T };

    const enriched = enrichSession(session, db);
    if ((enriched.readiness?.missingRequired?.length ?? 0) > 0) {
      return {
        status: 409,
        body: {
          message: "Summary generation blocked by deterministic guardrails.",
          guardrails: buildGuardrails(enriched),
        } as T,
      };
    }

    const recommendation = String(body.nurseRecommendation ?? "");
    const summary = buildReadySummary(enriched, recommendation);
    const existingIndex = db.summaries.findIndex((item) => item.sessionId === session.id);
    if (existingIndex >= 0) {
      db.summaries[existingIndex] = summary;
    } else {
      db.summaries.unshift(summary);
    }
    saveDb(db);
    return { status: 201, body: summary as T };
  }

  const recommendationMatch = url.pathname.match(/^\/api\/v1\/sessions\/([^/]+)\/summary\/recommendation$/);
  if (method === "PUT" && recommendationMatch) {
    const session = db.sessions.find((item) => item.id === recommendationMatch[1]);
    if (!session) return { status: 404, body: { message: "Session not found." } as T };
    const enriched = enrichSession(session, db);
    let summary = db.summaries.find((item) => item.sessionId === session.id);
    const recommendation = String(body.nurseRecommendation ?? "");
    if (!summary) {
      const state =
        (enriched.readiness?.missingRequired?.length ?? 0) > 0 ? "GENERATION_BLOCKED" : "NO_ARTIFACT";
      summary = createBaseSummary(enriched, recommendation, state);
      db.summaries.unshift(summary);
    } else if (summary.state === "READY") {
      summary = buildReadySummary(enriched, recommendation);
      const index = db.summaries.findIndex((item) => item.sessionId === session.id);
      db.summaries[index] = summary;
    } else {
      summary = createBaseSummary(enriched, recommendation, summary.state);
      const index = db.summaries.findIndex((item) => item.sessionId === session.id);
      db.summaries[index] = summary;
    }
    saveDb(db);
    return { status: 200, body: summary as T };
  }

  const providerResponseMatch = url.pathname.match(/^\/api\/v1\/sessions\/([^/]+)\/summary\/provider-response$/);
  if (method === "PUT" && providerResponseMatch) {
    const session = db.sessions.find((item) => item.id === providerResponseMatch[1]);
    if (!session) return { status: 404, body: { message: "Session not found." } as T };
    const enriched = enrichSession(session, db);
    let summary = db.summaries.find((item) => item.sessionId === session.id);
    if (!summary) {
      summary = createBaseSummary(enriched, "", "NO_ARTIFACT");
      db.summaries.unshift(summary);
    }
    const updatedAt = new Date().toISOString();
    const text = String(body.providerResponse ?? "").trim();
    summary.clinicianAuthored.providerResponse = {
      text: text || null,
      status: text ? "provided" : "awaiting_provider_response",
      updatedAt: text ? updatedAt : null,
      userId: "user-nurse",
    };
    if (text && summary.communication?.chartNoteDraft) {
      const segment = {
        key: "provider-response",
        label: "Provider response / plan discussed",
        text,
        source: "clinician_authored" as const,
      };
      const segments = summary.communication.chartNoteDraft.segments.some(
        (item) => item.key === segment.key,
      )
        ? summary.communication.chartNoteDraft.segments.map((item) =>
            item.key === segment.key ? segment : item,
          )
        : [...summary.communication.chartNoteDraft.segments, segment];
      summary.communication.chartNoteDraft = {
        ...summary.communication.chartNoteDraft,
        segments,
        text: segments.map((item) => `${item.label}: ${item.text}`).join("\n"),
      };
    }
    saveDb(db);
    return { status: 200, body: summary as T };
  }

  if (method === "GET" && url.pathname === "/api/v1/tasks") {
    const status = url.searchParams.get("status");
    const patientId = url.searchParams.get("patientId");
    const sessionId = url.searchParams.get("sessionId");
    const tasks = db.tasks.filter(
      (task) =>
        (!status || task.status === status) &&
        (!patientId || task.patientId === patientId) &&
        (!sessionId || task.sessionId === sessionId),
    );
    return { status: 200, body: { tasks } as T };
  }

  if (method === "POST" && url.pathname === "/api/v1/tasks") {
    const patient = db.patients.find((item) => item.id === String(body.patientId ?? ""));
    if (!patient) return { status: 404, body: { message: "Patient not found." } as T };
    const task: FollowUpTask = {
      id: `task-${crypto.randomUUID()}`,
      facilityId: MOCK_FACILITY_ID,
      patientId: patient.id,
      patientName: `${patient.firstName} ${patient.lastName}`,
      patientRoom: patient.room,
      sessionId: body.sessionId ? String(body.sessionId) : null,
      title: String(body.title ?? "Follow-up task"),
      description: body.description ? String(body.description) : null,
      dueAt: body.dueAt ? String(body.dueAt) : null,
      priority: body.priority === "URGENT" ? "URGENT" : "ROUTINE",
      status: "OPEN",
      source: (body.source ?? "MANUAL") as FollowUpTask["source"],
      sourceDetail: body.sourceDetail ? String(body.sourceDetail) : null,
      createdByUserId: "user-nurse",
      completedByUserId: null,
      canceledByUserId: null,
      completedAt: null,
      canceledAt: null,
      cancelReason: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.tasks.unshift(task);
    saveDb(db);
    return { status: 201, body: task as T };
  }

  const completeTaskMatch = url.pathname.match(/^\/api\/v1\/tasks\/([^/]+)\/complete$/);
  if (method === "POST" && completeTaskMatch) {
    const task = db.tasks.find((item) => item.id === completeTaskMatch[1]);
    if (!task) return { status: 404, body: { message: "Task not found." } as T };
    task.status = "COMPLETED";
    task.completedAt = new Date().toISOString();
    task.completedByUserId = "user-nurse";
    task.updatedAt = new Date().toISOString();
    saveDb(db);
    return { status: 200, body: task as T };
  }

  const suggestionMatch = url.pathname.match(/^\/api\/v1\/sessions\/([^/]+)\/task-suggestions$/);
  if (method === "GET" && suggestionMatch) {
    const summary = db.summaries.find((item) => item.sessionId === suggestionMatch[1]);
    const responseText = summary?.clinicianAuthored.providerResponse?.text ?? "";
    const suggestions = responseText
      ? [
          {
            id: "mock-provider-follow-up",
            title: "Complete provider follow-up plan",
            description: "Review the documented provider response in the summary before completing.",
            dueAt: null,
            priority: "URGENT",
            source: "PROVIDER_RESPONSE_SUGGESTION",
            rationale: "Provider response was documented after the call.",
          },
        ]
      : [];
    return { status: 200, body: { suggestions } as T };
  }

  if (method === "GET" && url.pathname === "/api/v1/priorities") {
    const openTasks = db.tasks.filter((task) => task.status === "OPEN");
    const items = [
      ...openTasks.map((task, index) => ({
        id: `task:${task.id}`,
        kind: task.dueAt && new Date(task.dueAt).getTime() < Date.now() ? "overdue_task" : "open_task",
        rank: index + 1,
        score: task.priority === "URGENT" ? 100 : 40,
        severity: task.priority === "URGENT" ? "urgent" : "attention",
        reasons: [task.dueAt ? "Open follow-up task with due time" : "Open follow-up task"],
        patient: { id: task.patientId, name: task.patientName ?? "Resident", room: task.patientRoom ?? null },
        session: task.sessionId ? { id: task.sessionId, status: "OPEN_TASK" } : null,
        task: { id: task.id, status: task.status },
        primaryAction: { label: "Open resident", href: `/patients/${task.patientId}` },
        secondaryActions: [],
        createdAt: task.createdAt,
        dueAt: task.dueAt,
        source: task.source,
      })),
    ];
    return {
      status: 200,
      body: {
        asOf: new Date().toISOString(),
        windowHours: 24,
        items,
        counts: {
          overdueTasks: items.filter((item) => item.kind === "overdue_task").length,
          urgentSessions: 0,
          blockedPrep: 0,
        },
      } as T,
    };
  }

  if (method === "GET" && /\/api\/v1\/facilities\/[^/]+\/analytics\/unresolved-risk$/.test(url.pathname)) {
    const overdueTasks = db.tasks.filter(
      (task) => task.status === "OPEN" && task.dueAt && new Date(task.dueAt).getTime() < Date.now(),
    );
    const makeRow = (task: FollowUpTask) => ({
      id: `overdue:${task.id}`,
      kind: "overdue_task" as const,
      patient: {
        id: task.patientId,
        name: task.patientName ?? "Resident",
        room: task.patientRoom ?? null,
      },
      sessionId: task.sessionId,
      taskId: task.id,
      reason: `Overdue task: ${task.title}`,
      status: task.status,
      severity: task.priority === "URGENT" ? ("urgent" as const) : ("attention" as const),
      dueAt: task.dueAt,
      updatedAt: task.updatedAt,
      ageLabel: "overdue",
      action: { label: "Open resident", href: `/patients/${task.patientId}` },
    });
    return {
      status: 200,
      body: {
        facilityId: MOCK_FACILITY_ID,
        asOf: new Date().toISOString(),
        window: {
          from: url.searchParams.get("from") ?? new Date().toISOString(),
          to: url.searchParams.get("to") ?? new Date().toISOString(),
        },
        partialData: [],
        counts: {
          blockedSessions: 0,
          overdueTasks: overdueTasks.length,
          missingProviderResponses: db.summaries.filter(
            (summary) => !summary.clinicianAuthored.providerResponse?.text,
          ).length,
          urgentSessions: db.sessions.filter((session) => session.priority !== "ROUTINE").length,
          repeatConditionChanges: 0,
          highPriorityWork: overdueTasks.length,
        },
        drilldowns: {
          blockedSessions: [],
          overdueTasks: overdueTasks.map(makeRow),
          missingProviderResponses: [],
          urgentSessions: [],
          repeatConditionChanges: [],
          highPriorityWork: overdueTasks.map(makeRow),
        },
      } as T,
    };
  }

  if (
    method === "GET" &&
    (url.pathname === "/api/v1/admin/analytics" ||
      /\/api\/v1\/facilities\/[^/]+\/analytics$/.test(url.pathname))
  ) {
    const completed = db.sessions.filter((session) => session.status === "COMPLETED").length;
    const analytics: AnalyticsData = {
      callVolume: [
        { date: "2026-04-14", value: 4 },
        { date: "2026-04-15", value: 5 },
        { date: "2026-04-16", value: 6 },
        { date: "2026-04-17", value: 3 },
        { date: "2026-04-18", value: 7 },
        { date: "2026-04-19", value: 5 },
        { date: "2026-04-20", value: 6 },
      ],
      completionRate: Math.round((completed / Math.max(db.sessions.length, 1)) * 100),
      topComplaints: [
        { label: "Shortness of Breath", count: 5 },
        { label: "Fall", count: 4 },
        { label: "Fever", count: 3 },
      ],
      averagePrepTimeMinutes: 11,
      missingInfoBlockers: [
        { label: "Recent vitals missing", count: 3, severity: "high" },
        { label: "Medication reconciliation pending", count: 2, severity: "medium" },
        { label: "Provider callback pending", count: 1, severity: "low" },
      ],
      peakHours: [
        { hour: 8, count: 2 },
        { hour: 10, count: 4 },
        { hour: 12, count: 5 },
        { hour: 14, count: 3 },
        { hour: 16, count: 4 },
        { hour: 18, count: 2 },
      ],
    };

    return { status: 200, body: analytics as T };
  }

  return null;
}
