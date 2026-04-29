import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SummaryOutput } from "@careprep/shared";
import { ApiClientError } from "@/lib/api-client";

const generateMutate = vi.fn();
const generateReset = vi.fn();
const updateMutateAsync = vi.fn();
const updateProviderMutateAsync = vi.fn();

vi.mock("@/hooks/use-autosave", () => ({
  useAutosave: vi.fn(),
}));

vi.mock("@/features/summary/hooks/useSummary", () => ({
  useSummary: vi.fn(),
  useGenerateSummary: vi.fn(),
  useUpdateNurseRecommendation: vi.fn(),
  useUpdateProviderResponse: vi.fn(),
}));

vi.mock("@/features/checklist/hooks/useSession", () => ({
  useSession: vi.fn(() => ({ data: { patientId: "pat-001" } })),
}));

vi.mock("@/features/tasks/hooks/useTasks", () => ({
  useTasks: vi.fn(() => ({ data: { tasks: [] }, isLoading: false })),
  useTaskSuggestions: vi.fn(() => ({ data: { suggestions: [] } })),
  useCreateTask: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
  useCompleteTask: vi.fn(() => ({ mutate: vi.fn(), isPending: false })),
}));

import { SummaryContainer } from "@/features/summary/containers/SummaryContainer";
import {
  useGenerateSummary,
  useSummary,
  useUpdateNurseRecommendation,
  useUpdateProviderResponse,
} from "@/features/summary/hooks/useSummary";

function buildSummary(): SummaryOutput {
  return {
    sessionId: "sess-001",
    state: "NO_ARTIFACT",
    sourceFacts: {
      patientName: "Alice Johnson",
      patientRoom: "101A",
      patientMrn: "MRN-001",
      chiefComplaint: "Shortness of breath after therapy",
      mode: "RAPID",
      priority: "URGENT",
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
    clinicianAuthored: {
      recommendation: "Persisted provider callback request.",
      status: "provided",
      updatedAt: "2026-04-21T18:00:00.000Z",
    },
    provenance: {
      artifactType: "clinical_synthesis",
      version: 0,
      generatedAt: null,
      updatedAt: "2026-04-21T18:00:00.000Z",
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
        clinicalSynthesis: { artifactType: "clinical_synthesis", state: "omitted", source: "deterministic", outcome: "error", fallbackUsed: false, fallbackReason: null },
        sbar: { artifactType: "sbar", state: "omitted", source: "deterministic", outcome: "error", fallbackUsed: false, fallbackReason: null },
        messageDraft: { artifactType: "message_draft", state: "omitted", source: "deterministic", outcome: "error", fallbackUsed: false, fallbackReason: null },
        chartNoteDraft: { artifactType: "chart_note_draft", state: "omitted", source: "deterministic", outcome: "error", fallbackUsed: false, fallbackReason: null },
      },
    },
    legacy: {
      summaryText: null,
      handoffText: null,
    },
  };
}

describe("SummaryContainer", () => {
  beforeEach(() => {
    generateMutate.mockReset();
    generateReset.mockReset();
    updateMutateAsync.mockReset();
    updateProviderMutateAsync.mockReset();

    vi.mocked(useSummary).mockReturnValue({
      data: buildSummary(),
      isLoading: false,
      error: null,
    } as ReturnType<typeof useSummary>);
    vi.mocked(useGenerateSummary).mockReturnValue({
      mutate: generateMutate,
      isPending: false,
      isError: false,
      reset: generateReset,
    } as unknown as ReturnType<typeof useGenerateSummary>);
    vi.mocked(useUpdateNurseRecommendation).mockReturnValue({
      mutateAsync: updateMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateNurseRecommendation>);
    vi.mocked(useUpdateProviderResponse).mockReturnValue({
      mutateAsync: updateProviderMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateProviderResponse>);
  });

  it("preserves the saved clinician recommendation during no-artifact auto-generation", async () => {
    render(<SummaryContainer sessionId="sess-001" />);

    await waitFor(() => {
      expect(generateMutate).toHaveBeenCalledWith({
        sessionId: "sess-001",
        nurseRecommendation: "Persisted provider callback request.",
      });
    });
  });

  it("prefers a newer unsaved recommendation when retrying synthesis", async () => {
    const user = userEvent.setup();

    vi.mocked(useGenerateSummary).mockReturnValue({
      mutate: generateMutate,
      isPending: false,
      isError: true,
      reset: generateReset,
    } as unknown as ReturnType<typeof useGenerateSummary>);

    render(<SummaryContainer sessionId="sess-001" />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Retry synthesis" })).toBeInTheDocument();
    });

    const recommendationField = screen.getByLabelText("Clinician-authored recommendation");
    await user.clear(recommendationField);
    await user.type(recommendationField, " Request urgent provider callback after CXR review. ");
    await user.click(screen.getByRole("button", { name: "Retry synthesis" }));

    await waitFor(() => {
      expect(generateMutate).toHaveBeenLastCalledWith({
        sessionId: "sess-001",
        nurseRecommendation: "Request urgent provider callback after CXR review.",
      });
    });

    expect(generateReset).toHaveBeenCalledTimes(1);
  });

  it("renders an inline recovery state when the summary query fails", () => {
    vi.mocked(useSummary).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new ApiClientError(404, "Summary not found."),
    } as unknown as ReturnType<typeof useSummary>);

    render(<SummaryContainer sessionId="sess-001" />);

    expect(
      screen.getByRole("heading", { name: "This summary could not be opened right now." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "This summary no longer exists in the active workspace. Refresh the archive before retrying.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to summaries" })).toHaveAttribute(
      "href",
      "/summaries",
    );
  });
});
