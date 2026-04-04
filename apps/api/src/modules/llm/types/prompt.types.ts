/**
 * Prompt template and versioning types.
 */

export interface PromptTemplate {
  id: string;
  version: number;
  systemPrompt: string;
  userPromptTemplate: string;
  maxTokens: number;
  temperature: number;
}

export interface PromptVersion {
  id: string;
  version: number;
  active: boolean;
}
