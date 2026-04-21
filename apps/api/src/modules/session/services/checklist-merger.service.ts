import type { ChecklistQuestion, ChecklistSection } from "../types/session.types.js";
import type { MergeInput } from "../types/checklist.types.js";

/**
 * Checklist merger service.
 *
 * Merges questions from multiple sources into a single ordered checklist.
 * Order: emergency → required → LLM-suggested → auto-populated.
 * Deduplicates by question text (case-insensitive).
 */
export class ChecklistMergerService {
  /**
   * Merges and deduplicates questions from all sources into sections.
   * Required questions are ALWAYS included regardless of LLM output.
   */
  merge(input: MergeInput): ChecklistSection[] {
    const allQuestions = [
      ...input.emergencyQuestions,
      ...input.requiredQuestions,
      ...input.optionalBankQuestions,
      ...input.aiSuggestedQuestions,
      ...input.autoPopulatedQuestions,
    ];

    const deduped = this.deduplicate(allQuestions);
    const ordered = this.orderByPriority(deduped);
    return this.groupIntoSections(ordered);
  }

  /**
   * Deduplicates questions by text (case-insensitive).
   * Earlier entries win (emergency > required > optional_bank > ai_suggested > auto-populated).
   */
  private deduplicate(questions: ChecklistQuestion[]): ChecklistQuestion[] {
    const seen = new Map<string, ChecklistQuestion>();
    for (const q of questions) {
      const key = q.text
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .replace(/\s+/g, " ");
      if (!seen.has(key)) {
        seen.set(key, q);
      }
    }
    return Array.from(seen.values());
  }

  /**
   * Orders questions by source priority:
   * emergency(0) → required(1) → optional_bank(2) → ai_suggested(3) → auto_populated(4)
   */
  private orderByPriority(questions: ChecklistQuestion[]): ChecklistQuestion[] {
    const priority: Record<string, number> = {
      emergency: 0,
      required: 1,
      optional_bank: 2,
      ai_suggested: 3,
      auto_populated: 4,
    };

    return [...questions].sort((a, b) => {
      const pa = priority[a.source] ?? 4;
      const pb = priority[b.source] ?? 4;
      return pa - pb;
    });
  }

  /** Groups ordered questions into sections by source type. */
  private groupIntoSections(questions: ChecklistQuestion[]): ChecklistSection[] {
    const sections: ChecklistSection[] = [];
    const sectionMap = new Map<string, ChecklistQuestion[]>();

    for (const q of questions) {
      const existing = sectionMap.get(q.source) ?? [];
      existing.push(q);
      sectionMap.set(q.source, existing);
    }

    let sectionIndex = 0;
    for (const [, qs] of sectionMap) {
      const source = qs[0]?.source;
      sections.push({
        id: `section-${sectionIndex++}`,
        title: this.sectionTitleForSource(source, qs.length),
        description: this.sectionDescriptionForSource(source),
        provenanceKind: source,
        collapsedByDefault: source === "ai_suggested" && qs.length > 3,
        questions: qs,
      });
    }

    return sections;
  }

  private sectionTitleForSource(source: string | undefined, count: number): string {
    switch (source) {
      case "emergency":
        return "Emergency Assessment";
      case "required":
        return "Required Assessment";
      case "optional_bank":
        return "Additional Assessment";
      case "ai_suggested":
        return `Suggested follow-ups (${count})`;
      case "auto_populated":
        return "Auto-Populated Data";
      default:
        return "Other";
    }
  }

  private sectionDescriptionForSource(source: string | undefined): string | undefined {
    if (source !== "ai_suggested") return undefined;
    return "Optional prompts generated from the current concern and recent local context.";
  }
}
