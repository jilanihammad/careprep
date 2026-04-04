/**
 * Prompt registry — loads versioned templates, returns active version.
 */

import type { PromptTemplate } from "../types/prompt.types.js";
import { classifyComplaintV1 } from "./templates/classify-complaint.v1.js";
import { generateChecklistV1 } from "./templates/generate-checklist.v1.js";
import { generateSummaryV1 } from "./templates/generate-summary.v1.js";
import { generateHandoffV1 } from "./templates/generate-handoff.v1.js";

const registry: Map<string, PromptTemplate[]> = new Map();

function registerTemplate(template: PromptTemplate): void {
  const existing = registry.get(template.id) ?? [];
  existing.push(template);
  existing.sort((a, b) => b.version - a.version);
  registry.set(template.id, existing);
}

// Register all templates
registerTemplate(classifyComplaintV1);
registerTemplate(generateChecklistV1);
registerTemplate(generateSummaryV1);
registerTemplate(generateHandoffV1);

export function getActivePrompt(id: string): PromptTemplate {
  const versions = registry.get(id);
  if (!versions || versions.length === 0) {
    throw new Error(`No prompt template found for id: "${id}"`);
  }
  // Safe: we checked length > 0 above
  const active = versions[0] as PromptTemplate;
  return active;
}

export function renderPrompt(template: PromptTemplate, vars: Record<string, string>): string {
  let rendered = template.userPromptTemplate;
  for (const [key, value] of Object.entries(vars)) {
    rendered = rendered.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), value);
  }
  return rendered;
}

export function listPrompts(): Array<{ id: string; version: number }> {
  const result: Array<{ id: string; version: number }> = [];
  for (const [id, versions] of registry.entries()) {
    for (const v of versions) {
      result.push({ id, version: v.version });
    }
  }
  return result;
}
