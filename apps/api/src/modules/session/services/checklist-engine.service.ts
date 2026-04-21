import type { IChecklistEngine } from "../interfaces/checklist-engine.interface.js";
import type {
  ChecklistGenerationInput,
  ChecklistGenerationResult,
} from "../types/checklist.types.js";
import type { ChecklistQuestion } from "../types/session.types.js";
import type { EmergencyCheckService } from "./emergency-check.service.js";
import type { ChecklistMergerService } from "./checklist-merger.service.js";
import type { AutoPopulateService } from "./auto-populate.service.js";

const LLM_TIMEOUT_MS = 3_000;

/**
 * Checklist generation pipeline:
 * 1. Emergency check (runs FIRST)
 * 2. Fetch question bank for complaint + mode
 * 3. Call LLM to suggest questions (3s timeout, fallback to deterministic)
 * 4. Merge: required always included, dedup, order
 * 5. Auto-populate from EHR where possible
 * 6. STAT sessions: required only, skip LLM
 */

interface QuestionBankProvider {
  selectQuestions(
    facilityId: string,
    request: { complaintCategoryCode: string; mode: string },
  ): Promise<{
    questions: Array<{
      id: string;
      questionText: string;
      answerType: string;
      isRequired: boolean;
      options?: string[];
    }>;
  }>;
}

interface LLMProvider {
  generateChecklist(
    complaint: string,
    category: string,
    facilityId?: string,
    options?: { timeoutMs?: number },
  ): Promise<{
    provider: string;
    model: string;
    promptId: string;
    promptVersion: number;
    generatedAt: string;
    latencyMs: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    tokensUsed: number;
    fallbackUsed: boolean;
    fallbackReason: string | null;
    providerState: string;
    data: {
      sections: Array<{
        title: string;
        questions: Array<{ text: string; type: string; required: boolean; options?: string[] }>;
      }>;
    };
  }>;
}

export class ChecklistEngineService implements IChecklistEngine {
  constructor(
    private readonly emergencyCheck: EmergencyCheckService,
    private readonly merger: ChecklistMergerService,
    private readonly autoPopulate: AutoPopulateService,
    private readonly questionBank: QuestionBankProvider | null,
    private readonly llmProvider: LLMProvider | null,
  ) {}

  async generate(input: ChecklistGenerationInput): Promise<ChecklistGenerationResult> {
    // 1. Emergency check (runs FIRST, before anything else)
    const emergency = this.emergencyCheck.check(input.chiefComplaintText, input.complaintCategory);

    // Build emergency questions if triggered
    const emergencyQuestions: ChecklistQuestion[] = emergency.isEmergency
      ? this.buildEmergencyQuestions(emergency.instructions)
      : [];

    // 2. Fetch question bank for complaint + mode
    const bankQuestions = await this.fetchQuestionBank(
      input.facilityId,
      input.complaintCategory,
      input.mode,
    );

    const requiredQuestions = bankQuestions.filter((q) => q.required);
    const optionalBankQuestions = bankQuestions.filter((q) => !q.required);

    // 3. STAT sessions get short-form (required only, skip LLM)
    if (input.priority === "STAT") {
      const sections = this.merger.merge({
        emergencyQuestions,
        requiredQuestions,
        llmQuestions: [],
        autoPopulatedQuestions: [],
      });

      return {
        sections,
        source: "deterministic",
        isEmergency: emergency.isEmergency,
        emergencyProtocol: emergency.protocol,
      };
    }

    // 4. Call LLM to suggest questions (3s timeout, fallback to deterministic)
    let fallback = false;
    const { questions: llmQuestions, runtime: llmRuntime } = await this.fetchLLMQuestions(
      input.chiefComplaintText,
      input.complaintCategory,
      input.facilityId,
    );
    if (this.llmProvider && llmQuestions.length === 0) {
      fallback = true;
    }

    // 5. Merge: required always included, dedup, order
    const allLlmQuestions = [...optionalBankQuestions, ...llmQuestions];
    const sections = this.merger.merge({
      emergencyQuestions,
      requiredQuestions,
      llmQuestions: allLlmQuestions,
      autoPopulatedQuestions: [],
    });

    // 6. Auto-populate from EHR (currently no EHR data wired)
    const finalSections = sections.map((section) => ({
      ...section,
      questions: this.autoPopulate.populate(section.questions, null),
    }));

    const source = llmQuestions.length > 0 ? "merged" : "deterministic";

    return {
      sections: finalSections,
      source,
      isEmergency: emergency.isEmergency,
      emergencyProtocol: emergency.protocol,
      fallback,
      llmRuntime,
    };
  }

  private buildEmergencyQuestions(instructions: string[]): ChecklistQuestion[] {
    return instructions.map((instruction, i) => ({
      id: `emergency-${i}`,
      text: instruction,
      type: "YES_NO",
      required: true,
      source: "emergency" as const,
    }));
  }

  private async fetchQuestionBank(
    facilityId: string,
    category: string,
    mode: string,
  ): Promise<ChecklistQuestion[]> {
    if (!this.questionBank) return [];

    try {
      const result = await this.questionBank.selectQuestions(facilityId, {
        complaintCategoryCode: category,
        mode: mode as "RAPID" | "FULL",
      });

      return result.questions.map((q) => ({
        id: q.id,
        text: q.questionText,
        type: q.answerType,
        required: q.isRequired,
        source: (q.isRequired ? "required" : "llm") as "required" | "llm",
        options: q.options,
      }));
    } catch {
      return [];
    }
  }

  private async fetchLLMQuestions(
    complaint: string,
    category: string,
    facilityId: string,
  ): Promise<{
    questions: ChecklistQuestion[];
    runtime?: {
      provider: string;
      model: string;
      promptId: string;
      promptVersion: number;
      generatedAt: string;
      latencyMs: number;
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      tokensUsed: number;
      fallbackUsed: boolean;
      fallbackReason: string | null;
      providerState: string;
    };
  }> {
    if (!this.llmProvider) return { questions: [] };

    try {
      const result = await this.llmProvider.generateChecklist(complaint, category, facilityId, {
        timeoutMs: LLM_TIMEOUT_MS,
      });

      let questionIndex = 0;
      const questions: ChecklistQuestion[] = [];
      for (const section of result.data.sections) {
        for (const q of section.questions) {
          questions.push({
            id: `llm-${questionIndex++}`,
            text: q.text,
            type: q.type,
            required: false, // LLM cannot make questions required
            source: "llm" as const,
            options: q.options,
          });
        }
      }
      return {
        questions,
        runtime: {
          provider: result.provider,
          model: result.model,
          promptId: result.promptId,
          promptVersion: result.promptVersion,
          generatedAt: result.generatedAt,
          latencyMs: result.latencyMs,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          totalTokens: result.totalTokens,
          tokensUsed: result.tokensUsed,
          fallbackUsed: result.fallbackUsed,
          fallbackReason: result.fallbackReason,
          providerState: result.providerState,
        },
      };
    } catch {
      return { questions: [] }; // Fallback to deterministic on error
    }
  }
}
