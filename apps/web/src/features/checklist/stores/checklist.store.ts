import { create } from "zustand";
import type { ChecklistSection, ResponseValue } from "@careprep/shared";

interface ChecklistState {
  sessionId: string | null;
  sections: ChecklistSection[];
  responses: Record<string, ResponseValue>;
  emergencyAcknowledged: boolean;
  dirty: boolean;
  lastSavedAt: string | null;

  // Actions
  init: (
    sessionId: string,
    sections: ChecklistSection[],
    responses: Record<string, ResponseValue>,
  ) => void;
  setResponse: (questionId: string, value: unknown) => void;
  acknowledgeEmergency: () => void;
  markSaved: () => void;
  reset: () => void;
}

export const useChecklistStore = create<ChecklistState>((set) => ({
  sessionId: null,
  sections: [],
  responses: {},
  emergencyAcknowledged: false,
  dirty: false,
  lastSavedAt: null,

  init: (sessionId, sections, responses) =>
    set({
      sessionId,
      sections,
      responses,
      emergencyAcknowledged: false,
      dirty: false,
      lastSavedAt: null,
    }),

  setResponse: (questionId, value) =>
    set((state) => ({
      responses: {
        ...state.responses,
        [questionId]: {
          value,
          answeredAt: new Date().toISOString(),
          source: "nurse",
        },
      },
      dirty: true,
    })),

  acknowledgeEmergency: () => set({ emergencyAcknowledged: true }),

  markSaved: () => set({ dirty: false, lastSavedAt: new Date().toISOString() }),

  reset: () =>
    set({
      sessionId: null,
      sections: [],
      responses: {},
      emergencyAcknowledged: false,
      dirty: false,
      lastSavedAt: null,
    }),
}));
