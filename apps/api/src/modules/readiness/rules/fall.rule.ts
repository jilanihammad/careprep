import type { ChecklistQuestion } from "../../session/types/session.types.js";
import type { GuardrailQuestionMatcher, ReadinessRule } from "../types/readiness.types.js";

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export class FallRule implements ReadinessRule {
  readonly code = "FALL";
  readonly label = "Fall guardrails";

  warningMatchers(): GuardrailQuestionMatcher[] {
    return [
      {
        code: "MISSING_FALL_MECHANISM",
        label: "Mechanism of fall missing",
        section: "Fall Details",
        textPatterns: ["mechanism of fall"],
        message: "Mechanism of fall is still missing.",
      },
      {
        code: "MISSING_VISIBLE_INJURY_DETAIL",
        label: "Visible injury detail missing",
        section: "Injury Assessment",
        textPatterns: ["visible injury", "swelling", "deformity"],
        message: "Visible injury, swelling, or deformity details are still missing.",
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
