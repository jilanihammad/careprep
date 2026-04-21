import type { ChecklistQuestion } from "../../session/types/session.types.js";
import type { GuardrailQuestionMatcher, ReadinessRule } from "../types/readiness.types.js";

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export class GenericRule implements ReadinessRule {
  readonly code = "GENERIC";
  readonly label = "General clinical guardrails";

  warningMatchers(): GuardrailQuestionMatcher[] {
    return [
      {
        code: "MISSING_RELEVANT_HISTORY",
        label: "Recent history missing",
        section: "Context",
        textPatterns: ["relevant recent history", "recent history", "context"],
        message: "Relevant recent history or context is still missing.",
      },
      {
        code: "MISSING_PROVIDER_NOTIFICATION",
        label: "Provider notification status missing",
        section: "Escalation",
        textPatterns: ["provider been contacted", "provider contacted"],
        message: "Provider-notified status is missing.",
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
