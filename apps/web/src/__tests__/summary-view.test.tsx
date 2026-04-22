import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SummaryView } from "@/features/summary/components/SummaryView";
import type { SummaryOutput } from "@careprep/shared";

function buildSummary(overrides: Partial<SummaryOutput> = {}): SummaryOutput {
  return {
    sessionId: "sess-001",
    state: "READY",
    sourceFacts: {
      patientName: "Alice Johnson",
      patientRoom: "101A",
      patientMrn: "MRN-001",
      chiefComplaint: "Shortness of breath after therapy",
      mode: "RAPID",
      priority: "URGENT",
      vitals: [{ label: "Current vitals", value: "SpO2 91% on 2L", section: "Assessment" }],
      answeredResponses: [
        {
          label: "What changed from baseline?",
          value: "Needs more oxygen than usual.",
          section: "Assessment",
          questionId: "baseline",
        },
      ],
      urgencySupportFacts: ["Priority: URGENT", "SpO2 91% on 2L"],
    },
    guardrails: {
      status: "READY_WITH_WARNINGS",
      missingCriticalData: [],
      warnings: [
        {
          code: "MISSING_RECOMMENDED_CONTEXT",
          message: "Medication reconciliation is still recommended.",
          label: "Medication reconciliation is still recommended.",
          section: "Recommended context",
        },
      ],
      emergency: { active: false, protocol: null },
    },
    clinicalSynthesis: {
      keyFindings: {
        state: "generated",
        items: [{ text: "Resident is more short of breath than baseline.", source: "ai_generated" }],
      },
      urgencyRationale: {
        state: "generated",
        items: [{ text: "SpO2 is 91% on 2L.", source: "deterministic" }],
      },
      conciseNarrative: {
        text: "Resident developed increased work of breathing after therapy and now needs more oxygen than usual.",
        source: "ai_generated",
      },
    },
    communication: {
      sbar: {
        label: "SBAR",
        state: "generated",
        segments: [
          { key: "situation", label: "Situation", text: "Calling about increased shortness of breath.", source: "ai_generated" },
          { key: "background", label: "Background", text: "Resident needs more oxygen than usual.", source: "ai_generated" },
          { key: "assessment", label: "Assessment", text: "SpO2 is 91% on 2L.", source: "ai_generated" },
          { key: "recommendation", label: "Recommendation", text: "Request provider callback.", source: "clinician_authored" },
        ],
        text: "Situation: Calling about increased shortness of breath.\nBackground: Resident needs more oxygen than usual.\nAssessment: SpO2 is 91% on 2L.\nRecommendation: Request provider callback.",
      },
      messageDraft: {
        label: "Secure message",
        state: "generated",
        segments: [
          { key: "opening", label: "Opening", text: "Requesting provider review for shortness of breath.", source: "ai_generated" },
          { key: "clinical-update", label: "Clinical update", text: "SpO2 is 91% on 2L.", source: "ai_generated" },
          { key: "recommendation", label: "Recommendation", text: "Request provider callback.", source: "clinician_authored" },
        ],
        text: "Opening: Requesting provider review for shortness of breath. Clinical update: SpO2 is 91% on 2L. Recommendation: Request provider callback.",
      },
      chartNoteDraft: {
        label: "Chart note",
        state: "fallback",
        segments: [
          { key: "subjective", label: "Subjective", text: "Shortness of breath after therapy", source: "template_fallback" },
          { key: "objective", label: "Objective", text: "SpO2 is 91% on 2L.", source: "template_fallback" },
          { key: "assessment", label: "Assessment", text: "Provider communication requested.", source: "template_fallback" },
          { key: "recommendation", label: "Recommendation", text: "Request provider callback.", source: "clinician_authored" },
        ],
        text: "Subjective: Shortness of breath after therapy\nObjective: SpO2 is 91% on 2L.\nAssessment: Provider communication requested.\nRecommendation: Request provider callback.",
      },
    },
    clinicianAuthored: {
      recommendation: "Request provider callback.",
      status: "provided",
      updatedAt: "2026-04-21T18:00:00.000Z",
    },
    provenance: {
      artifactType: "clinical_synthesis",
      version: 2,
      generatedAt: "2026-04-21T18:00:00.000Z",
      updatedAt: "2026-04-21T18:00:00.000Z",
      provider: "openai",
      model: "gpt-4.1-mini",
      promptId: "generate-summary",
      promptVersion: 1,
      providerState: "available",
      latencyMs: 320,
      promptTokens: 120,
      completionTokens: 180,
      totalTokens: 300,
      cacheHit: false,
      outcome: "fallback",
      fallbackUsed: true,
      fallbackReason: "invalid_response",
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
          state: "fallback",
          source: "template_fallback",
          outcome: "fallback",
          fallbackUsed: true,
          fallbackReason: "invalid_response",
        },
      },
    },
    legacy: {
      summaryText: "Resident developed increased work of breathing after therapy and now needs more oxygen than usual.",
      handoffText: "Situation: Calling about increased shortness of breath.",
    },
    ...overrides,
  };
}

describe("SummaryView", () => {
  it("renders the launch synthesis surface with provenance-aware provider drafts", () => {
    render(
      <SummaryView
        summary={buildSummary()}
        recommendation="Request provider callback."
        onRecommendationChange={vi.fn()}
        isSavingRecommendation={false}
        isGenerating={false}
        onGenerate={vi.fn()}
      />,
    );

    expect(screen.getByText("What matters now")).toBeInTheDocument();
    expect(screen.getByText("AI-generated synthesis")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "SBAR" })).toBeInTheDocument();
    expect(screen.getByText("Standard drafting")).toBeInTheDocument();
    expect(screen.getAllByText("Clinician").length).toBeGreaterThan(0);
    expect(screen.queryByText("Structured context")).not.toBeInTheDocument();
    expect(screen.queryByText("Trust boundaries")).not.toBeInTheDocument();
  });

  it("shows an explicit generation-blocked state when no artifact exists", () => {
    render(
      <SummaryView
        summary={buildSummary({
          state: "GENERATION_BLOCKED",
          clinicalSynthesis: null,
          communication: null,
          provenance: {
            ...buildSummary().provenance,
            provider: null,
            model: null,
            generatedAt: null,
            promptTokens: null,
            completionTokens: null,
            totalTokens: null,
            outcome: "blocked",
            fallbackUsed: false,
          },
        })}
        recommendation=""
        onRecommendationChange={vi.fn()}
        isSavingRecommendation={false}
        isGenerating={false}
        onGenerate={vi.fn()}
      />,
    );

    expect(screen.getByText("Generation blocked by guardrails")).toBeInTheDocument();
    expect(screen.getByText("Missing critical data")).toBeInTheDocument();
  });
});
