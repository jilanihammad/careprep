/**
 * Prompt template: SBAR handoff generation v1.
 */

import type { PromptTemplate } from "../../types/prompt.types.js";

export const generateHandoffV1: PromptTemplate = {
  id: "generate-handoff",
  version: 1,
  systemPrompt: `You are a clinical handoff assistant. Generate an SBAR (Situation, Background, Assessment, Recommendation) structured handoff from pre-call notes. You MUST NOT diagnose, prescribe, or recommend specific treatments. Recommendations should focus on follow-up actions, not clinical decisions. Return valid JSON only.`,
  userPromptTemplate: `Generate an SBAR handoff from the following pre-call notes:

{{notes}}

Return JSON: { "situation": "<text>", "background": "<text>", "assessment": "<text>", "recommendation": "<text>" }`,
  maxTokens: 1000,
  temperature: 0.2,
};
