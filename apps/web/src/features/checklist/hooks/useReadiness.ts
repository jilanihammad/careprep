import { useMemo } from "react";
import type { ChecklistSection, ResponseValue, ReadinessState } from "@careprep/shared";

/**
 * Computes readiness client-side (deterministic, no server roundtrip).
 * A session is "ready" when all required questions have non-empty answers.
 */
export function useReadiness(
  sections: ChecklistSection[],
  responses: Record<string, ResponseValue>,
): ReadinessState {
  return useMemo(() => {
    const allQuestions = sections.flatMap((s) => s.questions);
    const requiredQuestions = allQuestions.filter((q) => q.required);
    const totalRequired = requiredQuestions.length;

    if (totalRequired === 0) {
      return { ready: true, score: 0, maxScore: 0, missingRequired: [], flags: [] };
    }

    const missingRequired: string[] = [];
    let answered = 0;

    for (const q of requiredQuestions) {
      const resp = responses[q.id];
      const hasValue =
        resp != null &&
        resp.value !== "" &&
        resp.value !== null &&
        resp.value !== undefined &&
        !(Array.isArray(resp.value) && resp.value.length === 0);

      if (hasValue) {
        answered++;
      } else {
        missingRequired.push(q.text);
      }
    }

    return {
      ready: missingRequired.length === 0,
      score: answered,
      maxScore: totalRequired,
      missingRequired,
      flags: [],
    };
  }, [sections, responses]);
}
