import type { IQuestionBankRepository } from "../interfaces/question-bank-repository.interface.js";
import type { IQuestionSelectionService } from "../interfaces/question-bank-service.interface.js";
import type { SelectionResult } from "../types/question-bank.types.js";
import type { SelectionRequestDto } from "../dtos/selection-request.dto.js";

const RAPID_MODE_LIMIT = 8;

export class QuestionSelectionService implements IQuestionSelectionService {
  constructor(private readonly repo: IQuestionBankRepository) {}

  async selectQuestions(
    facilityId: string,
    request: SelectionRequestDto,
  ): Promise<SelectionResult> {
    const { complaintCategoryCode, mode } = request;

    const allQuestions = await this.repo.findForSelection(facilityId, complaintCategoryCode, mode);

    // Deduplicate by questionText (facility-scoped overrides global)
    const seen = new Map<string, (typeof allQuestions)[0]>();
    for (const q of allQuestions) {
      const key = q.questionText.toLowerCase().trim();
      const existing = seen.get(key);
      // Prefer facility-scoped over global
      if (!existing || (q.facilityId !== null && existing.facilityId === null)) {
        seen.set(key, q);
      }
    }

    let deduped = Array.from(seen.values());

    // Required questions always included
    const required = deduped.filter((q) => q.isRequired);
    const optional = deduped.filter((q) => !q.isRequired);

    // Already sorted by importanceWeight desc from repo
    if (mode === "RAPID") {
      const remainingSlots = Math.max(0, RAPID_MODE_LIMIT - required.length);
      deduped = [...required, ...optional.slice(0, remainingSlots)];
    } else {
      deduped = [...required, ...optional];
    }

    return {
      questions: deduped,
      mode,
      totalAvailable: allQuestions.length,
    };
  }
}
