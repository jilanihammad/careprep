/**
 * Mock LLM adapter — returns realistic structured responses without API calls.
 */

import type {
  ILLMAdapter,
  LLMCallOptions,
  LLMAdapterResponse,
} from "../interfaces/llm-adapter.interface.js";
import type {
  ClassificationResult,
  ChecklistAugmentationInput,
  ChecklistResult,
  SummaryInput,
  SummaryResult,
  HandoffResult,
} from "../types/llm.types.js";
import { getActivePrompt } from "../prompts/prompt-registry.js";

export class MockAdapter implements ILLMAdapter {
  readonly name = "mock";

  async classifyComplaint(
    chiefComplaint: string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ClassificationResult>> {
    const prompt = getActivePrompt("classify-complaint");
    const category = this.inferCategory(chiefComplaint);
    return {
      data: {
        complaintCategory: category,
        confidence: 0.92,
        reasoning: `Classified "${chiefComplaint}" as ${category} based on keyword analysis.`,
      },
      model: "mock-v1",
      promptId: prompt.id,
      promptVersion: prompt.version,
      promptTokens: 30,
      completionTokens: 15,
      tokensUsed: 45,
    };
  }

  async generateChecklist(
    input: ChecklistAugmentationInput,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<ChecklistResult>> {
    const prompt = getActivePrompt("generate-checklist");
    const historyPrompt =
      input.recentSessions.length > 0 ? "Has this happened before?" : "Any recent changes in condition?";
    return {
      data: {
        complaintCategory: input.category,
        sections: [
          {
            title: "Suggested follow-ups",
            questions: [
              {
                text: "Describe what changed from the resident's usual baseline.",
                type: "FREE_TEXT",
                required: false,
                suggestionReason: "Helps the provider understand why the call is happening now.",
              },
              {
                text: historyPrompt,
                type: "YES_NO",
                required: false,
                suggestionReason: "Connects the current concern to recent session history.",
              },
              {
                text: "What is the nurse most concerned about right now?",
                type: "FREE_TEXT",
                required: false,
                suggestionReason: "Captures the bedside concern in plain language.",
              },
            ],
          },
        ],
      },
      model: "mock-v1",
      promptId: prompt.id,
      promptVersion: prompt.version,
      promptTokens: 110,
      completionTokens: 70,
      tokensUsed: 180,
    };
  }

  async generateSummary(
    input: SummaryInput | string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<SummaryResult>> {
    const prompt = getActivePrompt("generate-summary");
    const normalizedInput = normalizeSummaryInput(input);
    const complaint = normalizedInput.currentConcern?.complaint ?? normalizedInput.complaint ?? "current concern";
    const answeredResponses = normalizedInput.bedsideFacts?.answeredResponses ?? normalizedInput.answeredResponses ?? [];
    const vitals = normalizedInput.bedsideFacts?.vitals ?? normalizedInput.vitals ?? [];
    const riskFacts = normalizedInput.derivedContext?.riskFactors ?? normalizedInput.urgencySupportFacts ?? [];
    return {
      data: {
        summary: `Pre-call assessment based on provided notes. ${complaint.slice(0, 50)}...`,
        keyFindings: [
          `${complaint} remains the primary reason for provider outreach.`,
          answeredResponses[0]
            ? `${answeredResponses[0].label}: ${answeredResponses[0].value}`
            : "Checklist findings were reviewed before the call.",
        ],
        urgencyLevel: "MEDIUM",
        providerBrief: `Provider brief for ${complaint.toLowerCase()}. ${answeredResponses[0] ? `${answeredResponses[0].label}: ${answeredResponses[0].value}.` : "Current bedside findings were reviewed."} ${normalizedInput.currentConcern?.recommendation ?? normalizedInput.currentConcern?.fallbackDecisionNeeded ?? "Request provider guidance on the current change in condition."}`,
        clinicalSynthesis: {
          keyFindings: [
            `${complaint} remains the primary reason for provider outreach.`,
            answeredResponses[0]
              ? `${answeredResponses[0].label}: ${answeredResponses[0].value}`
              : "Checklist findings were reviewed before the call.",
          ],
          urgencyRationale:
            riskFacts.length > 0 ? riskFacts.slice(0, 3) : ["Current bedside findings support provider outreach."],
          conciseNarrative: `Provider brief for ${complaint.toLowerCase()}.`,
        },
        communication: {
          sbar: {
            situation: `${complaint} prompted the current call prep.`,
            background:
              answeredResponses[0]?.value ??
              "Recent assessment details were collected through the checklist.",
            assessment:
              vitals[0]?.value ??
              "Available assessment details suggest the provider should review the current change in condition.",
          },
          messageDraft: {
            opening: `Requesting provider review for ${complaint.toLowerCase()}.`,
            clinicalUpdate:
              riskFacts[0] ??
              "Current bedside findings were summarized from the checklist.",
          },
          chartNoteDraft: {
            subjective: complaint,
            objective:
              vitals.map((item) => `${item.label}: ${item.value}`).join("; ") ||
              "Objective findings were captured in the checklist.",
            assessment:
              riskFacts[0] ??
              "Provider communication is needed based on the current change in condition.",
          },
        },
      },
      model: "mock-v1",
      promptId: prompt.id,
      promptVersion: prompt.version,
      promptTokens: 80,
      completionTokens: 40,
      tokensUsed: 120,
    };
  }

  async generateHandoff(
    notes: string,
    _options?: LLMCallOptions,
  ): Promise<LLMAdapterResponse<HandoffResult>> {
    const prompt = getActivePrompt("generate-handoff");
    return {
      data: {
        situation: `Patient presenting with concerns as documented. ${notes.slice(0, 30)}`,
        background: "Review of recent medical history and current medications completed.",
        assessment: "Clinical assessment indicates need for provider evaluation.",
        recommendation: "Recommend provider review within standard timeframe.",
      },
      model: "mock-v1",
      promptId: prompt.id,
      promptVersion: prompt.version,
      promptTokens: 95,
      completionTokens: 55,
      tokensUsed: 150,
    };
  }

  private inferCategory(complaint: string): ClassificationResult["complaintCategory"] {
    const lower = complaint.toLowerCase();
    const mapping: Record<string, ClassificationResult["complaintCategory"]> = {
      breath: "SHORTNESS_OF_BREATH",
      chest: "CHEST_PAIN",
      fever: "FEVER",
      fall: "FALL",
      confus: "MENTAL_STATUS_CHANGE",
      pain: "PAIN",
      medic: "MEDICATION_ISSUE",
      wound: "WOUND_CONCERN",
      vital: "ABNORMAL_VITALS",
      behav: "BEHAVIORAL_CONCERN",
      nausea: "NAUSEA_VOMITING",
      vomit: "NAUSEA_VOMITING",
      urin: "URINARY_CONCERN",
      skin: "SKIN_INTEGRITY",
      stomach: "GI_CONCERN",
      bowel: "GI_CONCERN",
      refus: "REFUSAL_OF_CARE",
    };
    for (const [keyword, cat] of Object.entries(mapping)) {
      if (lower.includes(keyword)) return cat;
    }
    return "OTHER";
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
  return input;
}
