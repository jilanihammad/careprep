import { createHash } from "node:crypto";
import type { IChecklistEngine } from "../interfaces/checklist-engine.interface.js";
import type {
  ChecklistGenerationInput,
  ChecklistGenerationResult,
} from "../types/checklist.types.js";
import type {
  ChecklistQuestion,
  ChecklistQuestionProvenance,
  ChecklistRuntimeMetadata,
} from "../types/session.types.js";
import type { AiProviderState, AiFallbackReason } from "@careprep/shared";
import type { EmergencyCheckService } from "./emergency-check.service.js";
import type { ChecklistMergerService } from "./checklist-merger.service.js";
import type { AutoPopulateService } from "./auto-populate.service.js";
import type { ChecklistAugmentationContextService } from "./checklist-augmentation-context.service.js";
import type { ChecklistAugmentationInput, ChecklistQuestionType } from "../../llm/types/llm.types.js";

const LLM_TIMEOUT_MS = 3_000;

/**
 * Checklist generation pipeline:
 * 1. Emergency check (runs FIRST)
 * 2. Fetch question bank for complaint + mode
 * 3. Call LLM to suggest questions (3s timeout, fallback to deterministic)
 * 4. Merge: required always included, dedup, order
 * 5. Auto-populate from EHR where possible
 * 6. STAT and emergency sessions: deterministic only, skip LLM augmentation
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
    input: ChecklistAugmentationInput,
    facilityId?: string,
    options?: { timeoutMs?: number; cache?: boolean; fallbackMode?: "deterministic" | "empty" },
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
    fallbackReason: AiFallbackReason | null;
    providerState: AiProviderState;
    cacheHit: boolean;
    data: {
      sections: Array<{
        title: string;
        questions: Array<{
          text: string;
          type: ChecklistQuestionType;
          required: boolean;
          options?: string[];
          suggestionReason?: string;
        }>;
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
    private readonly augmentationContext: ChecklistAugmentationContextService | null,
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

    // 3. STAT sessions stay short-form deterministic-only at launch
    if (input.priority === "STAT") {
      const sections = this.merger.merge({
        emergencyQuestions,
        requiredQuestions,
        optionalBankQuestions: [],
        aiSuggestedQuestions: [],
        autoPopulatedQuestions: [],
      });

      return {
        sections,
        source: "deterministic",
        isEmergency: emergency.isEmergency,
        emergencyProtocol: emergency.protocol,
        runtime: buildChecklistRuntime({
          outcome: "blocked",
          fallbackUsed: true,
          fallbackReason: "deterministic_only",
          provider: "deterministic",
          model: "stat-deterministic-checklist",
          providerState: "disabled",
        }),
      };
    }

    // 4. Emergency-driven sessions stay deterministic-only at launch
    if (emergency.isEmergency) {
      const sections = this.merger.merge({
        emergencyQuestions,
        requiredQuestions,
        optionalBankQuestions,
        aiSuggestedQuestions: [],
        autoPopulatedQuestions: [],
      });

      return {
        sections,
        source: "deterministic",
        isEmergency: emergency.isEmergency,
        emergencyProtocol: emergency.protocol,
        runtime: buildChecklistRuntime({
          outcome: "blocked",
          fallbackUsed: true,
          fallbackReason: "deterministic_only",
          provider: "deterministic",
          model: "emergency-deterministic-checklist",
          providerState: "disabled",
        }),
      };
    }

    // 5. Call LLM to suggest questions (3s timeout, fallback to deterministic)
    const augmentationInput = await this.buildAugmentationInput(input);
    const { questions: aiSuggestedQuestions, runtime } = await this.fetchLLMQuestions(
      augmentationInput,
      input.facilityId,
    );

    // 6. Merge: required always included, dedup, order
    const sections = this.merger.merge({
      emergencyQuestions,
      requiredQuestions,
      optionalBankQuestions,
      aiSuggestedQuestions,
      autoPopulatedQuestions: [],
    });

    // 7. Auto-populate from EHR (currently no EHR data wired)
    const finalSections = sections.map((section) => ({
      ...section,
      questions: this.autoPopulate.populate(section.questions, null),
    }));

    const source = aiSuggestedQuestions.length > 0 ? "merged" : "deterministic";

    return {
      sections: finalSections,
      source,
      isEmergency: emergency.isEmergency,
      emergencyProtocol: emergency.protocol,
      runtime: {
        ...runtime,
        aiSuggestionsPresent: aiSuggestedQuestions.length > 0,
        aiSuggestionCount: aiSuggestedQuestions.length,
      },
    };
  }

  private buildEmergencyQuestions(instructions: string[]): ChecklistQuestion[] {
    return instructions.map((instruction, i) => ({
      id: `emergency-${i}`,
      text: instruction,
      type: "YES_NO",
      required: true,
      source: "emergency",
      provenance: { kind: "emergency" },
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
        source: q.isRequired ? "required" : "optional_bank",
        provenance: { kind: q.isRequired ? "required" : "optional_bank" },
        options: q.options,
      }));
    } catch {
      return [];
    }
  }

  private async fetchLLMQuestions(
    augmentationInput: ChecklistAugmentationInput,
    facilityId: string,
  ): Promise<{
    questions: ChecklistQuestion[];
    runtime: ChecklistRuntimeMetadata;
  }> {
    if (!this.llmProvider) return { questions: [], runtime: buildChecklistRuntime() };

    try {
      const result = await this.llmProvider.generateChecklist(augmentationInput, facilityId, {
        timeoutMs: LLM_TIMEOUT_MS,
        cache: false,
        fallbackMode: "empty",
      });

      const questions: ChecklistQuestion[] = [];
      const generatedAt = result.generatedAt;
      for (const section of result.data.sections) {
        for (const q of section.questions) {
          const normalized = normalizeAiQuestion(q.type, q.options);
          if (!normalized) continue;
          questions.push(
            this.buildAiQuestion({
              text: q.text,
              type: normalized.type,
              options: normalized.options,
              provider: result.provider,
              generatedAt,
              suggestionReason: q.suggestionReason,
            }),
          );
        }
      }
      return {
        questions,
        runtime: buildChecklistRuntime(result),
      };
    } catch {
      return {
        questions: [],
        runtime: buildChecklistRuntime({
          outcome: "fallback",
          fallbackUsed: true,
          fallbackReason: "provider_error",
          providerState: "unavailable",
          provider: "deterministic",
          model: "empty-fallback-v1",
        }),
      };
    }
  }

  private async buildAugmentationInput(
    input: ChecklistGenerationInput,
  ): Promise<ChecklistAugmentationInput> {
    if (!this.augmentationContext) {
      return buildFallbackAugmentationInput(input);
    }

    try {
      return await this.augmentationContext.build(input);
    } catch {
      return buildFallbackAugmentationInput(input);
    }
  }

  private buildAiQuestion(input: {
    text: string;
    type: string;
    options?: string[];
    provider: string;
    generatedAt: string;
    suggestionReason?: string;
  }): ChecklistQuestion {
    const normalizedText = normalizeText(input.text);
    const idSeed = `${normalizedText}:${input.type}:${(input.options ?? []).join("|")}`;
    const provenance: ChecklistQuestionProvenance = {
      kind: "ai_suggested",
      provider: input.provider,
      generatedAt: input.generatedAt,
      suggestionReason: input.suggestionReason,
    };

    return {
      id: `ai-${createHash("sha1").update(idSeed).digest("hex").slice(0, 10)}`,
      text: input.text.trim(),
      type: input.type,
      required: false,
      source: "ai_suggested",
      provenance,
      options: input.options,
    };
  }
}

function buildChecklistRuntime(
  runtime?: Partial<
    ChecklistRuntimeMetadata & {
      aiSuggestionsPresent: boolean;
      aiSuggestionCount: number;
    }
  >,
): ChecklistRuntimeMetadata {
  return {
    artifactType: "checklist_augmentation",
    aiSuggestionsPresent: runtime?.aiSuggestionsPresent ?? false,
    aiSuggestionCount: runtime?.aiSuggestionCount ?? 0,
    outcome: runtime?.outcome ?? "success",
    fallbackUsed: runtime?.fallbackUsed ?? false,
    fallbackReason: runtime?.fallbackReason ?? null,
    provider: runtime?.provider ?? null,
    model: runtime?.model ?? null,
    promptId: runtime?.promptId ?? null,
    promptVersion: runtime?.promptVersion ?? null,
    generatedAt: runtime?.generatedAt ?? null,
    latencyMs: runtime?.latencyMs ?? null,
    promptTokens: runtime?.promptTokens ?? null,
    completionTokens: runtime?.completionTokens ?? null,
    totalTokens: runtime?.totalTokens ?? null,
    providerState: runtime?.providerState ?? null,
    cacheHit: runtime?.cacheHit ?? false,
  };
}

function buildFallbackAugmentationInput(
  input: ChecklistGenerationInput,
): ChecklistAugmentationInput {
  return {
    chiefComplaint: input.chiefComplaintText,
    category: (input.complaintCategory === "GENERIC" ? "OTHER" : input.complaintCategory) as ChecklistAugmentationInput["category"],
    mode: input.mode as ChecklistAugmentationInput["mode"],
    priority: input.priority as ChecklistAugmentationInput["priority"],
    patient: {
      ageBand: null,
      codeStatus: null,
      allergiesSummary: null,
    },
    guardrails: {
      status: "READY",
      blockers: [],
      warnings: [],
    },
    recentSessions: [],
  };
}

function normalizeAiQuestion(
  type: ChecklistQuestionType,
  options?: string[],
): { type: string; options?: string[] } | null {
  if (type === "SCALE") {
    return { type: "NUMERIC" };
  }

  if (type === "TIMESTAMP") {
    return { type: "FREE_TEXT" };
  }

  if (type === "SELECT") {
    if (!options || options.length === 0) return null;
    return { type, options };
  }

  if (type === "MULTI_SELECT") {
    if (!options || options.length === 0) return null;
    return { type, options };
  }

  if (type === "FREE_TEXT" || type === "YES_NO" || type === "NUMERIC") {
    return { type, options };
  }

  return null;
}

function normalizeText(text: string): string {
  return text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ");
}
