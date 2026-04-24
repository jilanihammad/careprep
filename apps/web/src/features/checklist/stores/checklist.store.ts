import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ChecklistSection, ResponseValue } from "@careprep/shared";
import { apiClient } from "@/lib/api-client";

/**
 * Safe localStorage getter for zustand persist.
 * Returns an in-memory fallback in SSR / test environments where localStorage
 * is absent or non-functional (e.g., jsdom without --localstorage-file).
 */
/** In-memory Storage fallback used in SSR/test/jsdom. */
const memoryMap = new Map<string, string>();
const memoryStorage: Storage = {
  get length() {
    return memoryMap.size;
  },
  clear: () => memoryMap.clear(),
  getItem: (key: string) => memoryMap.get(key) ?? null,
  key: (index: number) => [...memoryMap.keys()][index] ?? null,
  removeItem: (key: string) => {
    memoryMap.delete(key);
  },
  setItem: (key: string, value: string) => {
    memoryMap.set(key, value);
  },
};

function getSafeStorage(): Storage {
  try {
    const ls = globalThis.localStorage;
    if (ls && typeof ls.setItem === "function" && typeof ls.getItem === "function") {
      const testKey = "__zustand_storage_test__";
      ls.setItem(testKey, "1");
      ls.removeItem(testKey);
      return ls;
    }
  } catch {
    // fall through
  }
  return memoryStorage;
}

interface EmergencyAckEntry {
  userId: string;
  role: string;
  acknowledgedAt: string;
}

function getQuestionTypeById(sections: ChecklistSection[], questionId: string) {
  for (const section of sections) {
    const match = section.questions.find((question) => question.id === questionId);
    if (match) return match.type;
  }

  return undefined;
}

function normalizeResponseValue(value: unknown, questionType: string | undefined) {
  if (value === undefined) {
    return { keep: false as const };
  }

  if (questionType !== "timestamp") {
    return { keep: true as const, value };
  }

  if (typeof value !== "string" || value.trim().length === 0) {
    return { keep: false as const };
  }

  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) {
    return { keep: false as const };
  }

  return { keep: true as const, value: timestamp.toISOString() };
}

function sanitizeResponses(
  sections: ChecklistSection[],
  responses: Record<string, ResponseValue>,
): Record<string, ResponseValue> {
  return Object.fromEntries(
    Object.entries(responses).flatMap(([questionId, response]) => {
      const normalized = normalizeResponseValue(
        response?.value,
        getQuestionTypeById(sections, questionId),
      );

      if (!normalized.keep) {
        return [];
      }

      return [
        [
          questionId,
          {
            ...response,
            value: normalized.value,
          },
        ],
      ];
    }),
  );
}

interface ChecklistState {
  sessionId: string | null;
  sections: ChecklistSection[];
  responses: Record<string, ResponseValue>;
  emergencyAcknowledged: boolean;
  emergencyAck: EmergencyAckEntry | null;
  dirty: boolean;
  lastSavedAt: string | null;

  // Actions
  init: (
    sessionId: string,
    sections: ChecklistSection[],
    responses: Record<string, ResponseValue>,
  ) => void;
  setResponse: (questionId: string, value: unknown) => void;
  acknowledgeEmergency: (userId: string, role: string) => void;
  markSaved: () => void;
  reset: () => void;
}

/** Trailing-edge debounce timer handle */
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleDebouncedSave(saveFn: () => Promise<void>, delayMs: number = 2000) {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => void saveFn(), delayMs);
}

export function cancelDebouncedSave() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

export const useChecklistStore = create<ChecklistState>()(
  persist(
    (set) => ({
      sessionId: null,
      sections: [],
      responses: {},
      emergencyAcknowledged: false,
      emergencyAck: null,
      dirty: false,
      lastSavedAt: null,

      init: (sessionId, sections, responses) =>
        set({
          sessionId,
          sections,
          responses: sanitizeResponses(sections, responses),
          emergencyAcknowledged: false,
          emergencyAck: null,
          dirty: false,
          lastSavedAt: null,
        }),

      setResponse: (questionId, value) =>
        set((state) => {
          const normalized = normalizeResponseValue(
            value,
            getQuestionTypeById(state.sections, questionId),
          );

          if (!normalized.keep) {
            const nextResponses = { ...state.responses };
            delete nextResponses[questionId];

            return {
              responses: nextResponses,
              dirty: true,
            };
          }

          return {
            responses: {
              ...state.responses,
              [questionId]: {
                value: normalized.value,
                answeredAt: new Date().toISOString(),
                source: "nurse",
              },
            },
            dirty: true,
          };
        }),

      acknowledgeEmergency: (userId: string, role: string) => {
        const entry: EmergencyAckEntry = {
          userId,
          role,
          acknowledgedAt: new Date().toISOString(),
        };

        set((state) => {
          // Fire-and-forget POST to server
          if (state.sessionId) {
            void apiClient(`/api/v1/sessions/${state.sessionId}/emergency-ack`, {
              method: "POST",
              body: JSON.stringify(entry),
            });
          }

          return {
            emergencyAcknowledged: true,
            emergencyAck: entry,
          };
        });
      },

      markSaved: () => set({ dirty: false, lastSavedAt: new Date().toISOString() }),

      reset: () =>
        set({
          sessionId: null,
          sections: [],
          responses: {},
          emergencyAcknowledged: false,
          emergencyAck: null,
          dirty: false,
          lastSavedAt: null,
        }),
    }),
    {
      name: "careprep-checklist",
      storage: createJSONStorage(getSafeStorage),
      partialize: (state) => ({
        sessionId: state.sessionId,
        responses: state.responses,
        emergencyAcknowledged: state.emergencyAcknowledged,
        emergencyAck: state.emergencyAck,
        dirty: state.dirty,
        lastSavedAt: state.lastSavedAt,
      }),
    },
  ),
);
