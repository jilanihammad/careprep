import type { ChecklistQuestion } from "../../session/types/session.types.js";
import type { GuardrailQuestionMatcher, ReadinessRule } from "../types/readiness.types.js";

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export class ChestPainRule implements ReadinessRule {
  readonly code = "CHEST_PAIN";
  readonly label = "Chest pain guardrails";

  warningMatchers(): GuardrailQuestionMatcher[] {
    return [
      {
        code: "MISSING_RADIATION_CONTEXT",
        label: "Radiation pattern missing",
        section: "Chest Pain Assessment",
        textPatterns: ["radiating to the arm", "radiating to the jaw", "radiating"],
        message: "Chest-pain radiation details are still missing.",
      },
      {
        code: "MISSING_ASSOCIATED_SYMPTOMS",
        label: "Associated symptoms missing",
        section: "Associated Symptoms",
        textPatterns: ["diaphoresis", "nausea"],
        message: "Associated diaphoresis or nausea is still undocumented.",
      },
    ];
  }

  findWarningQuestions(questions: ChecklistQuestion[]): ChecklistQuestion[] {
    return questions.filter((question) => {
      const text = normalize(question.text);
      return this.warningMatchers().some((matcher) =>
        matcher.textPatterns.some((pattern) => text.includes(normalize(pattern))),
      );
    });
  }
}
