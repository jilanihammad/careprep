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
      ...input.llmQuestions,
      ...input.autoPopulatedQuestions,
    ];

    const deduped = this.deduplicate(allQuestions);
    const ordered = this.orderByPriority(deduped);
    return this.groupIntoSections(ordered);
  }

  /**
   * Deduplicates questions by text (case-insensitive).
   * Earlier entries win (emergency > required > llm > auto-populated).
   */
  private deduplicate(questions: ChecklistQuestion[]): ChecklistQuestion[] {
    const seen = new Map<string, ChecklistQuestion>();
    for (const q of questions) {
      const key = q.text.toLowerCase().trim();
      if (!seen.has(key)) {
        seen.set(key, q);
      }
    }
    return Array.from(seen.values());
  }

  /**
   * Orders questions by source priority:
   * emergency(0) → required(1) → llm(2) → auto_populated(3)
   */
  private orderByPriority(questions: ChecklistQuestion[]): ChecklistQuestion[] {
    const priority: Record<string, number> = {
      emergency: 0,
      required: 1,
      llm: 2,
      auto_populated: 3,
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
      const sectionTitle = this.sectionTitleForSource(q.source);
      const existing = sectionMap.get(sectionTitle) ?? [];
      existing.push(q);
      sectionMap.set(sectionTitle, existing);
    }

    let sectionIndex = 0;
    for (const [title, qs] of sectionMap) {
      sections.push({
        id: `section-${sectionIndex++}`,
        title,
        questions: qs,
      });
    }

    return sections;
  }

  private sectionTitleForSource(source: string): string {
    switch (source) {
      case "emergency":
        return "Emergency Assessment";
      case "required":
        return "Required Assessment";
      case "llm":
        return "Additional Assessment";
      case "auto_populated":
        return "Auto-Populated Data";
      default:
        return "Other";
    }
  }
}
