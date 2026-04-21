import type { ChecklistQuestion } from "../../session/types/session.types.js";
import type { GuardrailQuestionMatcher, ReadinessRule } from "../types/readiness.types.js";

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export class ShortnessOfBreathRule implements ReadinessRule {
  readonly code = "SHORTNESS_OF_BREATH";
  readonly label = "Shortness-of-breath guardrails";

  warningMatchers(): GuardrailQuestionMatcher[] {
    return [
      {
        code: "MISSING_DYSPNEA_CONTEXT",
        label: "Dyspnea context missing",
        section: "Respiratory",
        textPatterns: ["exertion", "at rest"],
        message: "Whether the dyspnea is worse with exertion or at rest is still missing.",
      },
      {
        code: "MISSING_RESPIRATORY_ASSOCIATED_SYMPTOMS",
        label: "Associated respiratory symptoms missing",
        section: "Respiratory",
        textPatterns: ["cough", "wheezing"],
        message: "Associated cough or wheezing is still undocumented.",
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
