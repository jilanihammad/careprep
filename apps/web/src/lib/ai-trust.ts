import type { ChecklistRuntimeMetadata, SummaryProvenance } from "@careprep/shared";

export interface AiTrustState {
  tone: "healthy" | "fallback" | "disabled";
  title: string;
  description: string;
}

export function getChecklistTrustState(runtime: ChecklistRuntimeMetadata | undefined): AiTrustState | null {
  if (!runtime) return null;

  if (runtime.outcome === "disabled" || runtime.fallbackReason === "deterministic_only") {
    return {
      tone: "disabled",
      title: "Using standard questions",
      description: "AI suggestions are turned off. The core checklist workflow is unchanged.",
    };
  }

  if (runtime.fallbackUsed || runtime.outcome === "fallback" || runtime.providerState === "unavailable") {
    return {
      tone: "fallback",
      title: "AI suggestions unavailable; core workflow unaffected",
      description: "CarePrep is using the standard checklist questions for this session.",
    };
  }

  if (runtime.aiSuggestionsPresent) {
    return {
      tone: "healthy",
      title: "AI suggestions available",
      description: "Suggested follow-up questions were added alongside the standard checklist.",
    };
  }

  return {
    tone: "disabled",
    title: "Using standard questions",
    description: "This checklist is running on deterministic questions only.",
  };
}

export function getSummaryTrustState(provenance: SummaryProvenance): AiTrustState {
  if (provenance.outcome === "blocked") {
    return {
      tone: "disabled",
      title: "Summary waiting on required data",
      description: "Complete the missing critical data before provider-ready output can be generated.",
    };
  }

  if (!provenance.generatedAt && provenance.provider === null && !provenance.fallbackUsed) {
    return {
      tone: "disabled",
      title: "Summary not generated yet",
      description: "Core guardrails are visible now. Provider-ready output appears after generation succeeds.",
    };
  }

  if (provenance.outcome === "disabled" || provenance.fallbackReason === "deterministic_only") {
    return {
      tone: "disabled",
      title: "Using standard provider drafting",
      description: "AI synthesis is off for this summary. CarePrep is showing structured bedside facts and standard provider-facing wording instead.",
    };
  }

  if (provenance.fallbackUsed || provenance.outcome === "fallback" || provenance.providerState === "unavailable") {
    return {
      tone: "fallback",
      title: "Part of this briefing used standard drafting",
      description: "Provider-facing wording fell back to CarePrep templates for at least one section, while the bedside facts and clinician recommendation stayed intact.",
    };
  }

  return {
    tone: "healthy",
    title: "AI-assisted provider briefing",
    description: "CarePrep is using AI to compress the bedside packet into provider-facing wording while keeping the documented facts and clinician recommendation as the source of truth.",
  };
}
