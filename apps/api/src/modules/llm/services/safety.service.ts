/**
 * Safety filter service — 3-tier validation of LLM outputs.
 *
 * Tier 1: Schema validation via Zod
 * Tier 2: Regex ban list (diagnoses, prescriptions, treatment advice)
 * Tier 3: LLM secondary scan (stub — always passes for now)
 */

import { z } from "zod";
import type {
  SafetyFilterResult,
  SafetyViolation,
  BannedPhraseMatch,
} from "../types/safety.types.js";
import { COMPLAINT_CATEGORIES } from "../types/llm.types.js";

// --- Zod Schemas for LLM output validation ---

const classificationSchema = z.object({
  complaintCategory: z.enum(COMPLAINT_CATEGORIES),
  confidence: z.number().min(0).max(1),
  reasoning: z.string(),
});

const questionSchema = z.object({
  text: z.string(),
  type: z.enum(["FREE_TEXT", "YES_NO", "NUMERIC", "MULTI_SELECT", "SELECT"]),
  required: z.boolean(),
  options: z.array(z.string()).optional(),
  suggestionReason: z.string().optional(),
});

const checklistSchema = z.object({
  complaintCategory: z.enum(COMPLAINT_CATEGORIES),
  sections: z
    .array(
      z.object({
        title: z.string(),
        questions: z.array(questionSchema).min(1),
      }),
    )
    .min(1),
});

const summarySchema = z.object({
  summary: z.string().optional(),
  keyFindings: z.array(z.string()).optional(),
  urgencyLevel: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  clinicalSynthesis: z
    .object({
      keyFindings: z.array(z.string()).optional(),
      urgencyRationale: z.array(z.string()).optional(),
      conciseNarrative: z.string().optional(),
    })
    .nullable()
    .optional(),
  communication: z
    .object({
      sbar: z
        .object({
          situation: z.string().optional(),
          background: z.string().optional(),
          assessment: z.string().optional(),
        })
        .nullable()
        .optional(),
      messageDraft: z
        .object({
          opening: z.string().optional(),
          clinicalUpdate: z.string().optional(),
        })
        .nullable()
        .optional(),
      chartNoteDraft: z
        .object({
          subjective: z.string().optional(),
          objective: z.string().optional(),
          assessment: z.string().optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});

const handoffSchema = z.object({
  situation: z.string(),
  background: z.string(),
  assessment: z.string(),
  recommendation: z.string(),
});

const schemas: Record<string, z.ZodTypeAny> = {
  classification: classificationSchema,
  checklist: checklistSchema,
  summary: summarySchema,
  handoff: handoffSchema,
};

// --- Banned phrases (regex) ---

const BANNED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\byou should take\b/i, reason: "Treatment recommendation" },
  { pattern: /\bdiagnos(?:is|ed|e)\b.*\b(?:is|are|with)\b/i, reason: "Diagnosis statement" },
  { pattern: /\bprescri(?:be|bed|ption)\b/i, reason: "Prescription language" },
  { pattern: /\btake\s+\d+\s*mg\b/i, reason: "Dosage recommendation" },
  { pattern: /\byou (?:have|are suffering from)\b/i, reason: "Diagnosis statement" },
  {
    pattern: /\brecommend(?:ed)?\s+(?:medication|drug|treatment)\b/i,
    reason: "Treatment recommendation",
  },
  {
    pattern: /\bstart(?:ing)?\s+(?:on|with)\s+(?:medication|antibiotic)/i,
    reason: "Treatment recommendation",
  },
];

export class SafetyService {
  /**
   * Run all 3 tiers of safety filtering on LLM output.
   */
  validate(outputType: string, data: unknown): SafetyFilterResult {
    const violations: SafetyViolation[] = [];

    // Tier 1: Schema validation
    const schemaViolations = this.validateSchema(outputType, data);
    violations.push(...schemaViolations);

    // Tier 2: Regex ban list (only on string content)
    const textContent = this.extractText(data);
    const regexViolations = this.checkBannedPhrases(textContent);
    violations.push(...regexViolations);

    // Tier 3: LLM secondary scan (stub — always passes)
    const llmViolations = this.llmSecondaryCheck(textContent);
    violations.push(...llmViolations);

    return { passed: violations.length === 0, violations };
  }

  private validateSchema(outputType: string, data: unknown): SafetyViolation[] {
    const schema = schemas[outputType];
    if (!schema) return [];

    const result = schema.safeParse(data);
    if (result.success) return [];

    return result.error.issues.map((issue) => ({
      tier: "schema" as const,
      message: `Schema violation at ${issue.path.join(".")}: ${issue.message}`,
    }));
  }

  private checkBannedPhrases(text: string): SafetyViolation[] {
    const violations: SafetyViolation[] = [];
    for (const { pattern, reason } of BANNED_PATTERNS) {
      const match = pattern.exec(text);
      if (match) {
        const phraseMatch: BannedPhraseMatch = {
          phrase: match[0],
          context: text.slice(Math.max(0, match.index - 20), match.index + match[0].length + 20),
          position: match.index,
        };
        violations.push({ tier: "regex", message: reason, match: phraseMatch });
      }
    }
    return violations;
  }

  /** Stub: LLM secondary scan — always passes. Ready for future implementation. */
  private llmSecondaryCheck(_text: string): SafetyViolation[] {
    return [];
  }

  private extractText(data: unknown): string {
    if (typeof data === "string") return data;
    if (data && typeof data === "object") return JSON.stringify(data);
    return String(data);
  }
}
