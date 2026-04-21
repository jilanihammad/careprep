/**
 * Prompt template: summary generation v1.
 */

import type { PromptTemplate } from "../../types/prompt.types.js";

export const generateSummaryV1: PromptTemplate = {
  id: "generate-summary",
  version: 1,
  systemPrompt: `You are a clinical communication assistant helping nurses prepare provider outreach. Use only the supplied structured input. Do not invent facts, diagnoses, medications, or treatment instructions. You may phrase the clinical picture, but clinician recommendation remains clinician-authored and must not be generated. Return valid JSON only.`,
  userPromptTemplate: `Use this structured summary input:

{{summaryInput}}

Return JSON with this exact shape:
{
  "clinicalSynthesis": {
    "keyFindings": ["<fact phrased for a clinician>", "..."],
    "urgencyRationale": ["<why this needs provider attention now>", "..."],
    "conciseNarrative": "<2-3 sentence synthesis using only the provided facts>"
  },
  "communication": {
    "sbar": {
      "situation": "<brief situation statement>",
      "background": "<relevant background>",
      "assessment": "<current assessment>"
    },
    "messageDraft": {
      "opening": "<short outreach opener>",
      "clinicalUpdate": "<1-2 sentence clinical update>"
    },
    "chartNoteDraft": {
      "subjective": "<subjective note content>",
      "objective": "<objective note content>",
      "assessment": "<assessment note content>"
    }
  }
}`,
  maxTokens: 1800,
  temperature: 0.2,
};
