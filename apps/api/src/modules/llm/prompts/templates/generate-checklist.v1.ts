/**
 * Prompt template: checklist generation v1.
 */

import type { PromptTemplate } from "../../types/prompt.types.js";

export const generateChecklistV1: PromptTemplate = {
  id: "generate-checklist",
  version: 2,
  systemPrompt: `You are a clinical pre-call checklist augmenter. Generate only optional follow-up questions for a nurse preparing to contact a provider. You MUST NOT diagnose, prescribe medication, recommend treatment, or convert any question into a required field. Use only the structured input provided. Return valid JSON only.`,
  userPromptTemplate: `Using the augmentation input below, generate optional suggested follow-up questions that may help the nurse prepare for a provider call.

Augmentation Input JSON:
{{augmentationInput}}

Rules:
- Return only optional questions.
- Keep the output tightly scoped to the current concern.
- Prefer concise bedside questions.
- Use only these question types: FREE_TEXT, YES_NO, NUMERIC, SELECT, MULTI_SELECT.
- For SELECT and MULTI_SELECT, include an options array.
- Do not repeat obvious deterministic checklist questions like basic vitals or required complaint facts unless the context clearly justifies a distinct follow-up.

Return JSON with:
{
  "complaintCategory": "<same category from input>",
  "sections": [
    {
      "title": "Suggested follow-ups",
      "questions": [
        {
          "text": "Question text",
          "type": "FREE_TEXT|YES_NO|NUMERIC|SELECT|MULTI_SELECT",
          "required": false,
          "options": ["only when needed"],
          "suggestionReason": "short optional explanation"
        }
      ]
    }
  ]
}`,
  maxTokens: 1000,
  temperature: 0.3,
};
