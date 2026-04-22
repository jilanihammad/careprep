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
      title: "Using standard drafting",
      description: "AI synthesis is off for this summary. CarePrep is using built-in clinical drafting instead.",
    };
  }

  if (provenance.fallbackUsed || provenance.outcome === "fallback" || provenance.providerState === "unavailable") {
    return {
      tone: "fallback",
      title: "Using standard drafting for part of this summary",
      description: "Some provider-ready wording came from built-in templates, while core clinical facts remain available.",
    };
  }

  return {
    tone: "healthy",
    title: "AI-assisted synthesis",
    description: "Deterministic findings and clinician-authored recommendation remain the source of truth.",
  };
}
