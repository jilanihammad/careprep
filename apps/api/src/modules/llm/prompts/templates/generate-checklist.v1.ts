/**
 * Prompt template: checklist generation v1.
 */

import type { PromptTemplate } from "../../types/prompt.types.js";

export const generateChecklistV1: PromptTemplate = {
  id: "generate-checklist",
  version: 1,
  systemPrompt: `You are a clinical pre-call checklist generator. Generate structured assessment questions for a nurse to ask during a pre-call. You MUST NOT diagnose, prescribe medication, or recommend specific treatments. Questions should gather clinical information only. Return valid JSON only.`,
  userPromptTemplate: `Generate a pre-call checklist for the following:

Chief Complaint: "{{chiefComplaint}}"
Category: {{category}}

Return JSON with sections array, each section has title and questions array. Each question has text, type (FREE_TEXT|YES_NO|SCALE|TIMESTAMP|SELECT), and required boolean.`,
  maxTokens: 1000,
  temperature: 0.3,
};
