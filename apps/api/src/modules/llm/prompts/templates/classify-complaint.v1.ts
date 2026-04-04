/**
 * Prompt template: complaint classification v1.
 */

import type { PromptTemplate } from "../../types/prompt.types.js";
import { COMPLAINT_CATEGORIES } from "../../types/llm.types.js";

export const classifyComplaintV1: PromptTemplate = {
  id: "classify-complaint",
  version: 1,
  systemPrompt: `You are a clinical intake classification assistant. Your ONLY job is to categorize a patient's chief complaint into one of the predefined categories. You MUST NOT diagnose, prescribe, or recommend treatment. Return valid JSON only.

Available categories: ${COMPLAINT_CATEGORIES.join(", ")}`,
  userPromptTemplate: `Classify the following chief complaint into one category.

Chief Complaint: "{{chiefComplaint}}"

Return JSON: { "complaintCategory": "<CATEGORY>", "confidence": <0-1>, "reasoning": "<brief>" }`,
  maxTokens: 200,
  temperature: 0.1,
};
