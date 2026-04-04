/**
 * Deterministic fallback checklists — one per complaint category.
 * Used when all LLM providers fail or circuit breakers are open.
 */

import type { ChecklistResult, ComplaintCategory } from "../types/llm.types.js";

import shortnessOfBreath from "./shortness-of-breath.json" with { type: "json" };
import chestPain from "./chest-pain.json" with { type: "json" };
import fever from "./fever.json" with { type: "json" };
import fall from "./fall.json" with { type: "json" };
import mentalStatusChange from "./mental-status-change.json" with { type: "json" };
import pain from "./pain.json" with { type: "json" };
import medicationIssue from "./medication-issue.json" with { type: "json" };
import woundConcern from "./wound-concern.json" with { type: "json" };
import abnormalVitals from "./abnormal-vitals.json" with { type: "json" };
import behavioralConcern from "./behavioral-concern.json" with { type: "json" };
import nauseaVomiting from "./nausea-vomiting.json" with { type: "json" };
import urinaryConcern from "./urinary-concern.json" with { type: "json" };
import skinIntegrity from "./skin-integrity.json" with { type: "json" };
import giConcern from "./gi-concern.json" with { type: "json" };
import refusalOfCare from "./refusal-of-care.json" with { type: "json" };
import other from "./other.json" with { type: "json" };

const fallbackMap = new Map<ComplaintCategory, ChecklistResult>([
  ["SHORTNESS_OF_BREATH", shortnessOfBreath as unknown as ChecklistResult],
  ["CHEST_PAIN", chestPain as unknown as ChecklistResult],
  ["FEVER", fever as unknown as ChecklistResult],
  ["FALL", fall as unknown as ChecklistResult],
  ["MENTAL_STATUS_CHANGE", mentalStatusChange as unknown as ChecklistResult],
  ["PAIN", pain as unknown as ChecklistResult],
  ["MEDICATION_ISSUE", medicationIssue as unknown as ChecklistResult],
  ["WOUND_CONCERN", woundConcern as unknown as ChecklistResult],
  ["ABNORMAL_VITALS", abnormalVitals as unknown as ChecklistResult],
  ["BEHAVIORAL_CONCERN", behavioralConcern as unknown as ChecklistResult],
  ["NAUSEA_VOMITING", nauseaVomiting as unknown as ChecklistResult],
  ["URINARY_CONCERN", urinaryConcern as unknown as ChecklistResult],
  ["SKIN_INTEGRITY", skinIntegrity as unknown as ChecklistResult],
  ["GI_CONCERN", giConcern as unknown as ChecklistResult],
  ["REFUSAL_OF_CARE", refusalOfCare as unknown as ChecklistResult],
  ["OTHER", other as unknown as ChecklistResult],
]);

export function getFallbackChecklist(category: ComplaintCategory): ChecklistResult {
  const checklist = fallbackMap.get(category);
  if (!checklist) {
    return fallbackMap.get("OTHER")!;
  }
  return checklist;
}

export function getAllFallbackChecklists(): Map<ComplaintCategory, ChecklistResult> {
  return new Map(fallbackMap);
}

export function hasFallbackChecklist(category: ComplaintCategory): boolean {
  return fallbackMap.has(category);
}
