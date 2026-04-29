import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChecklistContainer } from "@/features/checklist/containers/ChecklistContainer";
import { useChecklistStore } from "@/features/checklist/stores/checklist.store";

const push = vi.fn();
const saveMutateAsync = vi.fn();
const selectComplaintMutateAsync = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("@/hooks/use-autosave", () => ({
  useAutosave: vi.fn(),
}));

vi.mock("@/hooks/use-unsaved-changes", () => ({
  useUnsavedChanges: vi.fn(),
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({
    user: { sub: "user-001", role: "nurse" },
    onBeforeLogout: () => () => undefined,
  }),
}));

vi.mock("@/features/checklist/hooks/useSession", () => ({
  useSession: vi.fn(),
}));

vi.mock("@/features/checklist/hooks/useChecklist", () => ({
  useSaveResponses: vi.fn(),
  useExtractResponses: vi.fn(() => ({
    mutate: vi.fn(),
    data: null,
    isPending: false,
    isError: false,
    error: null,
  })),
}));

vi.mock("@/features/checklist/hooks/useGuardrails", () => ({
  useGuardrails: vi.fn(),
}));

vi.mock("@/features/checklist/hooks/useReadiness", () => ({
  useReadiness: vi.fn(),
}));

vi.mock("@/features/checklist/hooks/useSelectComplaint", () => ({
  useSelectComplaint: vi.fn(),
}));

import { useSession } from "@/features/checklist/hooks/useSession";
import { useSaveResponses } from "@/features/checklist/hooks/useChecklist";
import { useGuardrails } from "@/features/checklist/hooks/useGuardrails";
import { useReadiness } from "@/features/checklist/hooks/useReadiness";
import { useSelectComplaint } from "@/features/checklist/hooks/useSelectComplaint";

function renderChecklist() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ChecklistContainer sessionId="sess-001" />
    </QueryClientProvider>,
  );
}

describe("ChecklistContainer", () => {
  beforeEach(() => {
    push.mockReset();
    saveMutateAsync.mockReset();
    selectComplaintMutateAsync.mockReset();
    useChecklistStore.getState().reset();

    vi.mocked(useSession).mockReturnValue({
      data: {
        id: "sess-001",
        status: "IN_PROGRESS",
        patientId: "patient-001",
        patientName: "Robert Smith",
        patientRoom: "101A",
        patientMrn: "MRN-001",
        complaintCategoryId: "00000000-0000-4000-a000-000000000002",
        chiefComplaintText: "Shortness of breath after therapy",
        isEmergency: false,
        checklist: {
          sections: [
            {
              id: "section-1",
              title: "Required Assessment",
              questions: [
                {
                  id: "q1",
                  text: "Current oxygen flow",
                  type: "text",
                  required: true,
                  source: "deterministic",
                },
              ],
            },
          ],
        },
        responses: { answers: {} },
      },
      isLoading: false,
      error: null,
    } as unknown as ReturnType<typeof useSession>);

    vi.mocked(useGuardrails).mockReturnValue({
      data: {
        status: "BLOCKED",
        blockers: [],
        warnings: [],
        score: 0,
        maxScore: 1,
      },
    } as unknown as ReturnType<typeof useGuardrails>);

    vi.mocked(useReadiness).mockReturnValue({
      ready: false,
      missingRequired: [],
      score: 0,
      maxScore: 1,
    } as ReturnType<typeof useReadiness>);

    vi.mocked(useSaveResponses).mockReturnValue({
      mutateAsync: saveMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useSaveResponses>);

    vi.mocked(useSelectComplaint).mockReturnValue({
      mutateAsync: selectComplaintMutateAsync,
      isPending: false,
      isError: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSelectComplaint>);
  });

  it("lets the clinician change the complaint and regenerate the checklist", async () => {
    const user = userEvent.setup();
    renderChecklist();

    await user.click(screen.getByRole("button", { name: "Change complaint" }));

    expect(screen.getByRole("heading", { name: "Change Complaint" })).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Chief Complaint"));
    await user.type(screen.getByLabelText("Chief Complaint"), "Unwitnessed fall with hip pain");
    await user.click(screen.getByRole("button", { name: "Regenerate checklist" }));

    await waitFor(() => {
      expect(selectComplaintMutateAsync).toHaveBeenCalledWith({
        sessionId: "sess-001",
        complaintCategoryId: "00000000-0000-4000-a000-000000000002",
        chiefComplaintText: "Unwitnessed fall with hip pain",
      });
    });
  });
});
