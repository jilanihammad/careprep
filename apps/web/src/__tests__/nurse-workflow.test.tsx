import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { PatientCard } from "@/features/patient/components/PatientCard";
import { PatientList } from "@/features/patient/components/PatientList";
import { ChecklistSection } from "@/features/checklist/components/ChecklistSection";
import { ChecklistQuestion } from "@/features/checklist/components/ChecklistQuestion";
import { ReadinessStrip } from "@/features/checklist/components/ReadinessStrip";
import { EmergencyBanner } from "@/features/checklist/components/EmergencyBanner";
import { useChecklistStore } from "@/features/checklist/stores/checklist.store";

// ---------------------
// PatientCard
// ---------------------
describe("PatientCard", () => {
  it("renders name, room, and MRN", () => {
    render(
      <PatientCard
        id="p1"
        firstName="Jane"
        lastName="Smith"
        room="204A"
        mrn="MRN-1234"
        activeSessionId={null}
      />,
    );

    expect(screen.getByText("Smith, Jane")).toBeInTheDocument();
    expect(screen.getByTestId("patient-room")).toHaveTextContent("Room 204A");
    expect(screen.getByTestId("patient-mrn")).toHaveTextContent("MRN: MRN-1234");
  });

  it("shows Continue button when active session exists", () => {
    const onContinue = vi.fn();
    render(
      <PatientCard
        id="p1"
        firstName="Jane"
        lastName="Smith"
        room="204A"
        mrn="MRN-1234"
        activeSessionId="sess-1"
        onContinuePrep={onContinue}
      />,
    );

    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continue/i })).toBeInTheDocument();
  });
});

// ---------------------
// PatientList empty state
// ---------------------
describe("PatientList", () => {
  it("shows empty state when no patients", () => {
    render(<PatientList patients={[]} isLoading={false} onContinuePrep={vi.fn()} onStartPrep={vi.fn()} />);
    expect(screen.getByText("No patients found")).toBeInTheDocument();
  });

  it("shows loading skeletons", () => {
    render(<PatientList patients={[]} isLoading={true} onContinuePrep={vi.fn()} onStartPrep={vi.fn()} />);
    expect(screen.getByRole("status", { name: /loading/i })).toBeInTheDocument();
  });
});

// ---------------------
// ChecklistQuestion — input type rendering
// ---------------------
describe("ChecklistQuestion", () => {
  it("renders text input for type=text", () => {
    render(
      <ChecklistQuestion
        id="q1"
        text="Chief complaint"
        type="text"
        required={true}
        value=""
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Chief complaint")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Enter response...")).toBeInTheDocument();
  });

  it("renders number input for type=number", () => {
    render(
      <ChecklistQuestion
        id="q2"
        text="Blood pressure"
        type="number"
        required={false}
        value=""
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Blood pressure")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Enter value...")).toBeInTheDocument();
  });

  it("renders checkbox for type=boolean", () => {
    render(
      <ChecklistQuestion
        id="q3"
        text="Allergies confirmed?"
        type="boolean"
        required={true}
        value={false}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Allergies confirmed?")).toBeInTheDocument();
    // The "Yes" label for the checkbox
    expect(screen.getByText("Yes")).toBeInTheDocument();
  });

  it("renders EHR badge when ehrValue is provided", () => {
    render(
      <ChecklistQuestion
        id="q4"
        text="Weight"
        type="number"
        required={false}
        ehrValue="72.5"
        value={72.5}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText("EHR")).toBeInTheDocument();
  });

  it("renders a datetime input for timestamp questions and normalizes to ISO", async () => {
    const onChange = vi.fn();

    render(
      <ChecklistQuestion
        id="q5"
        text="Last bowel movement"
        type="timestamp"
        required={false}
        value="2026-04-23T18:30:00.000Z"
        onChange={onChange}
      />,
    );

    const input = screen.getByLabelText("Last bowel movement");
    expect(input).toHaveAttribute("type", "datetime-local");

    fireEvent.change(input, { target: { value: "2026-04-23T11:45" } });

    const lastCall = onChange.mock.calls.at(-1);
    expect(lastCall?.[0]).toBe("q5");
    expect(typeof lastCall?.[1]).toBe("string");
    expect(new Date(lastCall?.[1] as string).toISOString()).toBe(lastCall?.[1]);
  });
});

describe("ChecklistSection", () => {
  it("renders suggested follow-up guidance without adding per-question badge clutter", () => {
    render(
      <ChecklistSection
        id="ai-section"
        title="Suggested follow-ups (2)"
        description="Optional prompts generated from the current concern and recent local context."
        questions={[
          {
            id: "q1",
            text: "What changed from baseline?",
            type: "text",
            required: false,
            value: "",
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    expect(screen.getByText("Suggested follow-ups (2)")).toBeInTheDocument();
    expect(
      screen.getByText("Optional prompts generated from the current concern and recent local context."),
    ).toBeInTheDocument();
    expect(screen.getByText("What changed from baseline?")).toBeInTheDocument();
  });

  it("starts collapsed for overflowed suggested follow-ups until expanded", async () => {
    const user = userEvent.setup();
    render(
      <ChecklistSection
        id="ai-collapsed"
        title="Suggested follow-ups (4)"
        description="Optional prompts generated from the current concern and recent local context."
        defaultOpen={false}
        questions={[
          {
            id: "q2",
            text: "Which shift first noticed the change?",
            type: "text",
            required: false,
            value: "",
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    expect(screen.queryByText("Which shift first noticed the change?")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /suggested follow-ups \(4\)/i }));
    expect(screen.getByText("Which shift first noticed the change?")).toBeInTheDocument();
  });

  it("does not show AI helper copy for deterministic sections", () => {
    render(
      <ChecklistSection
        id="deterministic-section"
        title="Required Assessment"
        questions={[
          {
            id: "q3",
            text: "Current vitals",
            type: "text",
            required: true,
            value: "",
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    expect(screen.queryByText(/optional prompts generated/i)).not.toBeInTheDocument();
  });
});

// ---------------------
// ReadinessStrip
// ---------------------
describe("ReadinessStrip", () => {
  it("shows ready state", () => {
    render(
      <ReadinessStrip
        status="READY"
        score={5}
        maxScore={5}
        blockers={[]}
        warnings={[]}
      />,
    );

    expect(screen.getByText("Ready for summary")).toBeInTheDocument();
    expect(screen.getByText("100% complete (5/5)")).toBeInTheDocument();
  });

  it("shows not-ready state with missing fields", () => {
    render(
      <ReadinessStrip
        status="BLOCKED"
        score={2}
        maxScore={5}
        blockers={["Allergies", "Medications"]}
        warnings={[]}
      />,
    );

    expect(screen.getByText("Summary blocked")).toBeInTheDocument();
    expect(screen.getByText("Allergies")).toBeInTheDocument();
    expect(screen.getByText("Medications")).toBeInTheDocument();
  });
});

// ---------------------
// EmergencyBanner
// ---------------------
describe("EmergencyBanner", () => {
  it("does not render when not visible", () => {
    const { container } = render(<EmergencyBanner visible={false} onAcknowledge={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders emergency alert when visible", () => {
    render(<EmergencyBanner visible={true} onAcknowledge={vi.fn()} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Emergency protocol triggered")).toBeInTheDocument();
  });

  it("requires acknowledgment via button", async () => {
    const user = userEvent.setup();
    const onAck = vi.fn();
    render(<EmergencyBanner visible={true} onAcknowledge={onAck} />);

    const ackButton = screen.getByRole("button", { name: /acknowledge/i });
    expect(ackButton).toBeInTheDocument();

    await user.click(ackButton);
    expect(onAck).toHaveBeenCalledOnce();
  });
});

// ---------------------
// Zustand checklist store
// ---------------------
describe("Checklist Store", () => {
  it("initializes with session data", () => {
    const { init } = useChecklistStore.getState();

    init("sess-1", [{ id: "s1", title: "Vitals", questions: [] }], {});

    const state = useChecklistStore.getState();
    expect(state.sessionId).toBe("sess-1");
    expect(state.sections).toHaveLength(1);
    expect(state.dirty).toBe(false);
  });

  it("updates responses and marks dirty", () => {
    const { init, setResponse } = useChecklistStore.getState();

    init(
      "sess-2",
      [{ id: "s1", title: "Assessment", questions: [{ id: "q1", text: "Complaint", type: "text", required: false }] }],
      {},
    );
    setResponse("q1", "chest pain");

    const state = useChecklistStore.getState();
    expect(state.responses["q1"]).toBeDefined();
    expect(state.responses["q1"]?.value).toBe("chest pain");
    expect(state.responses["q1"]?.source).toBe("nurse");
    expect(state.dirty).toBe(true);
  });

  it("sanitizes persisted timestamp responses and drops invalid values", () => {
    const { init } = useChecklistStore.getState();

    init(
      "sess-4",
      [
        {
          id: "s1",
          title: "Assessment",
          questions: [
            { id: "q-ts", text: "Observed at", type: "timestamp", required: false },
            { id: "q-text", text: "Notes", type: "text", required: false },
          ],
        },
      ],
      {
        "q-ts": {
          value: "not-a-date",
          answeredAt: "2026-04-23T00:00:00.000Z",
          source: "nurse",
        },
        "q-text": {
          value: "baseline unchanged",
          answeredAt: "2026-04-23T00:00:00.000Z",
          source: "nurse",
        },
      },
    );

    const state = useChecklistStore.getState();
    expect(state.responses["q-ts"]).toBeUndefined();
    expect(state.responses["q-text"]?.value).toBe("baseline unchanged");
  });

  it("removes a timestamp response when the field is cleared", () => {
    const { init, setResponse } = useChecklistStore.getState();

    init(
      "sess-5",
      [
        {
          id: "s1",
          title: "Assessment",
          questions: [{ id: "q-ts", text: "Observed at", type: "timestamp", required: false }],
        },
      ],
      {},
    );

    setResponse("q-ts", "2026-04-23T11:45");
    setResponse("q-ts", undefined);

    const state = useChecklistStore.getState();
    expect(state.responses["q-ts"]).toBeUndefined();
    expect(state.dirty).toBe(true);
  });

  it("resets to initial state", () => {
    const { init, setResponse, reset } = useChecklistStore.getState();

    init("sess-3", [{ id: "s1", title: "Test", questions: [] }], {});
    setResponse("q1", "value");
    reset();

    const state = useChecklistStore.getState();
    expect(state.sessionId).toBeNull();
    expect(state.sections).toHaveLength(0);
    expect(state.responses).toEqual({});
    expect(state.dirty).toBe(false);
  });
});
