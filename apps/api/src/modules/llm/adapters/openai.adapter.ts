/**
 * OpenAI adapter — launch-scoped provider integration for checklist augmentation
 * and structured handoff generation. Unsupported launch capabilities remain disabled.
 */

import type {
  ILLMAdapter,
  LLMCallOptions,
  LLMAdapterResponse,
} from "../interfaces/llm-adapter.interface.js";
import { LLMProviderError } from "../errors/llm-provider.error.js";
import type {
  ClassificationResult,
  ChecklistAugmentationInput,
  ChecklistResult,
  SummaryInput,
  SummaryResult,
  HandoffResult,
} from "../types/llm.types.js";
import { getActivePrompt, renderPrompt } from "../prompts/prompt-registry.js";

export interface OpenAIAdapterConfig {
  apiKey: string | null;
  baseUrl: string;
  models: {
    checklist: string;
    summary?: string;
    handoff: string;
  };
  reasoning?: {
    summary?: OpenAIReasoningEffort | null;
    handoff?: OpenAIReasoningEffort | null;
  };
}

export type OpenAIReasoningEffort = "minimal" | "low" | "medium" | "high" | "none" | "xhigh";

interface OpenAIChatCompletionResponse {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

interface OpenAIResponsesResponse {
  model?: string;
  status?: string;
  output?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    total_tokens?: number;
  };
}

interface StructuredSchemaConfig {
  name: string;
  schema: Record<string, unknown>;
}

const SUMMARY_RESPONSE_SCHEMA: StructuredSchemaConfig = {
  name: "careprep_summary",
  schema: {
    type: "object",
    properties: {
      providerBrief: { type: "string" },
      communication: {
        type: "object",
        properties: {
          sbar: {
            type: "object",
            properties: {
              situation: { type: "string" },
              background: { type: "string" },
              assessment: { type: "string" },
            },
            required: ["situation", "background", "assessment"],
            additionalProperties: false,
          },
          messageDraft: {
            type: "object",
            properties: {
              opening: { type: "string" },
              clinicalUpdate: { type: "string" },
            },
            required: ["opening", "clinicalUpdate"],
            additionalProperties: false,
          },
          chartNoteDraft: {
            type: "object",
            properties: {
              subjective: { type: "string" },
              objective: { type: "string" },
              assessment: { type: "string" },
            },
            required: ["subjective", "objective", "assessment"],
            additionalProperties: false,
          },
        },
        required: ["sbar", "messageDraft", "chartNoteDraft"],
        additionalProperties: false,
      },
    },
    required: ["providerBrief", "communication"],
    additionalProperties: false,
  },
};

const HANDOFF_RESPONSE_SCHEMA: StructuredSchemaConfig = {
  name: "careprep_handoff",
  schema: {
    type: "object",
    properties: {
      situation: { type: "string" },
      background: { type: "string" },
      assessment: { type: "string" },
      recommendation: { type: "string" },
    },
    required: ["situation", "background", "assessment", "recommendation"],
    additionalProperties: false,
  },
};

export class OpenAIAdapter implements ILLMAdapter {
  readonly name = "openai";

  constructor(private readonly config: OpenAIAdapterConfig) {}

  async classifyComplaint(
    _chiefComplaint: string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ClassificationResult>> {
    throw new LLMProviderError(
      "unsupported_capability",
      "Complaint classification is intentionally disabled for the OpenAI launch path.",
      this.name,
    );
  }

  async generateChecklist(
    input: ChecklistAugmentationInput,
    options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ChecklistResult>> {
    const prompt = getActivePrompt("generate-checklist");
    return this.createChatStructuredCompletion<ChecklistResult>({
      promptId: prompt.id,
      promptVersion: prompt.version,
      model: this.config.models.checklist,
      systemPrompt: prompt.systemPrompt,
      userPrompt: renderPrompt(prompt, {
        augmentationInput: JSON.stringify(input, null, 2),
      }),
      temperature: options?.temperature ?? prompt.temperature,
      maxTokens: options?.maxTokens ?? prompt.maxTokens,
      timeoutMs: options?.timeoutMs,
    });
  }

  async generateSummary(
    input: SummaryInput | string,
    options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<SummaryResult>> {
    const prompt = getActivePrompt("generate-summary");
    const normalizedInput = normalizeSummaryInput(input);
    return this.createResponsesStructuredCompletion<SummaryResult>({
      promptId: prompt.id,
      promptVersion: prompt.version,
      model: this.config.models.summary ?? this.config.models.handoff,
      systemPrompt: prompt.systemPrompt,
      userPrompt: renderPrompt(prompt, {
        summaryInput: JSON.stringify(normalizedInput, null, 2),
      }),
      temperature: options?.temperature ?? prompt.temperature,
      maxTokens: options?.maxTokens ?? prompt.maxTokens,
      timeoutMs: options?.timeoutMs,
      schema: SUMMARY_RESPONSE_SCHEMA,
      reasoningEffort: this.config.reasoning?.summary ?? null,
    });
  }

  async generateHandoff(
    notes: string,
    options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<HandoffResult>> {
    const prompt = getActivePrompt("generate-handoff");
    return this.createResponsesStructuredCompletion<HandoffResult>({
      promptId: prompt.id,
      promptVersion: prompt.version,
      model: this.config.models.handoff,
      systemPrompt: prompt.systemPrompt,
      userPrompt: renderPrompt(prompt, { notes }),
      temperature: options?.temperature ?? prompt.temperature,
      maxTokens: options?.maxTokens ?? prompt.maxTokens,
      timeoutMs: options?.timeoutMs,
      schema: HANDOFF_RESPONSE_SCHEMA,
      reasoningEffort: this.config.reasoning?.handoff ?? null,
    });
  }

  private async createChatStructuredCompletion<T>(input: {
    promptId: string;
    promptVersion: number;
    model: string;
    systemPrompt: string;
    userPrompt: string;
    temperature: number;
    maxTokens: number;
    timeoutMs?: number;
  }): Promise<LLMAdapterResponse<T>> {
    if (!this.config.apiKey) {
      throw new LLMProviderError(
        "missing_api_key",
        "OpenAI adapter is not configured. Set OPENAI_API_KEY.",
        this.name,
      );
    }

    const controller = new AbortController();
    const timeoutMs = input.timeoutMs ?? 6_000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: input.model,
          messages: [
            { role: "system", content: input.systemPrompt },
            { role: "user", content: input.userPrompt },
          ],
          response_format: { type: "json_object" },
          max_completion_tokens: input.maxTokens,
          temperature: input.temperature,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new LLMProviderError(
          response.status === 401 || response.status === 403
            ? "invalid_api_key"
            : "provider_error",
          body || `OpenAI request failed with ${response.status}`,
          this.name,
        );
      }

      const json = (await response.json()) as OpenAIChatCompletionResponse;
      const content = json.choices?.[0]?.message?.content;
      if (!content) {
        throw new LLMProviderError(
          "invalid_response",
          "OpenAI response did not include a JSON message body.",
          this.name,
        );
      }

      let parsed: T;
      try {
        parsed = JSON.parse(content) as T;
      } catch {
        throw new LLMProviderError(
          "invalid_response",
          "OpenAI response content was not valid JSON.",
          this.name,
        );
      }

      return {
        data: parsed,
        model: json.model ?? input.model,
        promptId: input.promptId,
        promptVersion: input.promptVersion,
        promptTokens: json.usage?.prompt_tokens ?? 0,
        completionTokens: json.usage?.completion_tokens ?? 0,
        tokensUsed: json.usage?.total_tokens ?? 0,
      };
    } catch (error) {
      if (error instanceof LLMProviderError) {
        throw error;
      }
      if (error instanceof Error && error.name === "AbortError") {
        throw new LLMProviderError(
          "timeout",
          `OpenAI request timed out after ${timeoutMs}ms.`,
          this.name,
        );
      }
      throw new LLMProviderError(
        "provider_error",
        error instanceof Error ? error.message : "Unknown OpenAI provider failure.",
        this.name,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private async createResponsesStructuredCompletion<T>(input: {
    promptId: string;
    promptVersion: number;
    model: string;
    systemPrompt: string;
    userPrompt: string;
    temperature: number;
    maxTokens: number;
    timeoutMs?: number;
    schema: StructuredSchemaConfig;
    reasoningEffort?: OpenAIReasoningEffort | null;
  }): Promise<LLMAdapterResponse<T>> {
    if (!this.config.apiKey) {
      throw new LLMProviderError(
        "missing_api_key",
        "OpenAI adapter is not configured. Set OPENAI_API_KEY.",
        this.name,
      );
    }

    const controller = new AbortController();
    const timeoutMs = input.timeoutMs ?? 6_000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const requestBody: Record<string, unknown> = {
        model: input.model,
        instructions: input.systemPrompt,
        input: input.userPrompt,
        text: {
          format: {
            type: "json_schema",
            name: input.schema.name,
            strict: true,
            schema: input.schema.schema,
          },
        },
        max_output_tokens: input.maxTokens,
        store: false,
      };

      if (input.reasoningEffort) {
        requestBody.reasoning = { effort: input.reasoningEffort };
      }

      const response = await fetch(`${this.config.baseUrl}/responses`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new LLMProviderError(
          response.status === 401 || response.status === 403
            ? "invalid_api_key"
            : "provider_error",
          body || `OpenAI request failed with ${response.status}`,
          this.name,
        );
      }

      const json = (await response.json()) as OpenAIResponsesResponse;
      if (json.status !== "completed") {
        throw new LLMProviderError(
          "invalid_response",
          `OpenAI Responses payload was not completed (status: ${json.status ?? "unknown"}).`,
          this.name,
        );
      }

      const content = extractResponsesText(json);
      if (!content) {
        throw new LLMProviderError(
          "invalid_response",
          "OpenAI Responses payload did not include structured output text.",
          this.name,
        );
      }

      let parsed: T;
      try {
        parsed = JSON.parse(content) as T;
      } catch {
        throw new LLMProviderError(
          "invalid_response",
          "OpenAI Responses structured output was not valid JSON.",
          this.name,
        );
      }

      return {
        data: parsed,
        model: json.model ?? input.model,
        promptId: input.promptId,
        promptVersion: input.promptVersion,
        promptTokens: json.usage?.input_tokens ?? 0,
        completionTokens: json.usage?.output_tokens ?? 0,
        tokensUsed: json.usage?.total_tokens ?? 0,
      };
    } catch (error) {
      if (error instanceof LLMProviderError) {
        throw error;
      }
      if (error instanceof Error && error.name === "AbortError") {
        throw new LLMProviderError(
          "timeout",
          `OpenAI request timed out after ${timeoutMs}ms.`,
          this.name,
        );
      }
      throw new LLMProviderError(
        "provider_error",
        error instanceof Error ? error.message : "Unknown OpenAI provider failure.",
        this.name,
      );
    } finally {
      clearTimeout(timer);
    }
  }
}

function normalizeSummaryInput(input: SummaryInput | string): SummaryInput {
  if (typeof input === "string") {
    return {
      patient: {
        ageBand: null,
        codeStatus: null,
        allergiesSummary: null,
      },
      currentConcern: {
        complaint: input,
        mode: "RAPID",
        priority: "ROUTINE",
        recommendation: null,
        fallbackDecisionNeeded: "Request provider guidance on the current change in condition.",
      },
      bedsideFacts: {
        vitals: [],
        positives: [],
        negatives: [],
        answeredResponses: [],
      },
      chartContext: {
        diagnoses: [],
        medications: [],
        recentChanges: [],
        recentEvents: [],
        baseline: [],
        trends: [],
      },
      derivedContext: {
        keyPositives: [],
        keyNegatives: [],
        changedFromBaseline: [],
        riskFactors: [],
        missingCriticalData: [],
      },
      sectionAvailability: {
        chartContext: "unavailable",
        changedFromBaseline: "unavailable",
        communication: "available",
      },
    };
  }

  if (input.currentConcern && input.bedsideFacts && input.chartContext && input.derivedContext && input.sectionAvailability) {
    return input;
  }

  return {
    patient: input.patient,
    currentConcern: {
      complaint: input.complaint ?? "",
      mode: input.mode ?? "RAPID",
      priority: input.priority ?? "ROUTINE",
      recommendation: input.clinicianRecommendation ?? null,
      fallbackDecisionNeeded: "Request provider guidance on the current change in condition.",
    },
    bedsideFacts: {
      vitals: input.vitals ?? [],
      positives: [],
      negatives: [],
      answeredResponses: input.answeredResponses ?? [],
    },
    chartContext: {
      diagnoses: [],
      medications: [],
      recentChanges: [],
      recentEvents: [],
      baseline: [],
      trends: [],
    },
    derivedContext: {
      keyPositives: [],
      keyNegatives: [],
      changedFromBaseline: [],
      riskFactors: input.urgencySupportFacts ?? [],
      missingCriticalData: input.missingCriticalData ?? [],
    },
    sectionAvailability: {
      chartContext: "unavailable",
      changedFromBaseline: "unavailable",
      communication: "available",
    },
  };
}

function extractResponsesText(response: OpenAIResponsesResponse): string | null {
  for (const item of response.output ?? []) {
    if (item.type !== "message") continue;
    for (const contentItem of item.content ?? []) {
      if (contentItem.type === "output_text" && typeof contentItem.text === "string") {
        return contentItem.text;
      }
    }
  }
  return null;
}
