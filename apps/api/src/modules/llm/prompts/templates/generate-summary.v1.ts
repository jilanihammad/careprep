/**
 * Prompt template: summary generation v1.
 */

import type { PromptTemplate } from "../../types/prompt.types.js";

export const generateSummaryV1: PromptTemplate = {
  id: "generate-summary",
  version: 1,
  systemPrompt: `You are a clinical documentation assistant. Summarize pre-call assessment notes into a structured summary. You MUST NOT diagnose, prescribe, or recommend treatment. Focus on objective findings and patient-reported information. Return valid JSON only.`,
  userPromptTemplate: `Summarize the following pre-call assessment notes:

{{notes}}

Return JSON: { "summary": "<paragraph>", "keyFindings": ["<finding1>", ...], "urgencyLevel": "LOW|MEDIUM|HIGH|CRITICAL" }`,
  maxTokens: 1500,
  temperature: 0.4,
};
