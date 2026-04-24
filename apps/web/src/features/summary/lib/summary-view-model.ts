import type {
  SummaryArtifactState,
  SummaryChartContext,
  SummaryChartContextGroup,
  SummaryContentSource,
  SummaryListItem,
  SummaryMissingItem,
  SummaryOutput,
} from "@careprep/shared";

const MAX_LIST_ITEMS = 4;
const DEFAULT_CHART_NOTE = "CarePrep is ready for complaint-specific chart context here once the EHR feed is connected.";

const CHART_GROUP_METADATA = [
  { key: "baseline", title: "Baseline status" },
  { key: "diagnoses", title: "Relevant diagnoses" },
  { key: "medications", title: "Medication context" },
  { key: "recentChanges", title: "Recent changes" },
  { key: "recentEvents", title: "Recent related events" },
  { key: "trends", title: "Recent trends" },
] as const satisfies ReadonlyArray<{ key: keyof SummaryChartContext; title: string }>;

export interface SummaryDisplayListItem {
  text: string;
  source: SummaryContentSource;
}

export interface SummaryDisplayMissingItem extends SummaryDisplayListItem {
  severity: "blocking" | "important" | "unavailable";
}

export interface SummaryChartGroupView {
  key: keyof SummaryChartContext;
  title: string;
  items: SummaryDisplayListItem[];
  note: string | null;
  availability: SummaryChartContextGroup["availability"];
}

export interface SummaryViewModel {
  providerBrief: {
    text: string;
    source: SummaryContentSource;
    state: SummaryArtifactState;
  } | null;
  decisionNeeded: {
    text: string;
    source: SummaryContentSource;
    state: SummaryArtifactState;
  } | null;
  keyPositives: SummaryDisplayListItem[];
  keyNegatives: SummaryDisplayListItem[];
  changedFromBaseline: SummaryDisplayListItem[];
  riskFactors: SummaryDisplayListItem[];
  missingCriticalData: SummaryDisplayMissingItem[];
  chartContext: SummaryChartGroupView[];
}

export function buildSummaryViewModel(summary: SummaryOutput): SummaryViewModel {
  const keyPositives = dedupeListItems(
    summary.derivedContext?.keyPositives.items ??
      summary.clinicalSynthesis?.keyFindings.items ??
      derivePositiveFacts(summary),
  );
  const keyNegatives = dedupeListItems(
    summary.derivedContext?.keyNegatives.items ?? deriveNegativeFacts(summary),
  );
  const changedFromBaseline = dedupeListItems(
    summary.derivedContext?.changedFromBaseline.items ?? deriveChangedFacts(summary),
  );
  const riskFactors = dedupeListItems(
    summary.derivedContext?.riskFactors.items ?? deriveRiskFactors(summary),
  );
  const missingCriticalData = dedupeMissingItems(
    summary.derivedContext?.missingCriticalData.items ?? deriveMissingItems(summary),
  );

  return {
    providerBrief: resolveProviderBrief(summary, keyPositives, changedFromBaseline, riskFactors),
    decisionNeeded: resolveDecisionNeeded(summary),
    keyPositives,
    keyNegatives,
    changedFromBaseline,
    riskFactors,
    missingCriticalData,
    chartContext: buildChartContextGroups(summary.chartContext),
  };
}

function resolveProviderBrief(
  summary: SummaryOutput,
  keyPositives: SummaryDisplayListItem[],
  changedFromBaseline: SummaryDisplayListItem[],
  riskFactors: SummaryDisplayListItem[],
): SummaryViewModel["providerBrief"] {
  if (summary.providerBrief?.text) {
    return summary.providerBrief;
  }

  const legacyNarrative = summary.clinicalSynthesis?.conciseNarrative;
  if (legacyNarrative?.text) {
    return {
      text: legacyNarrative.text,
      source: legacyNarrative.source,
      state: summary.provenance.artifactStates.clinicalSynthesis.state,
    };
  }

  if (summary.state !== "READY") {
    return null;
  }

  const fallback = buildFallbackProviderBrief(summary, keyPositives, changedFromBaseline, riskFactors);
  return fallback
    ? {
        text: fallback,
        source: "template_fallback",
        state: "fallback",
      }
    : null;
}

function resolveDecisionNeeded(summary: SummaryOutput): SummaryViewModel["decisionNeeded"] {
  if (summary.decisionNeeded?.text) {
    return summary.decisionNeeded;
  }

  const recommendation = summary.clinicianAuthored.recommendation?.trim();
  if (recommendation) {
    return {
      text: recommendation,
      source: "clinician_authored",
      state: "generated",
    };
  }

  if (summary.state === "GENERATION_BLOCKED") {
    return {
      text: "Complete the missing critical data before escalating this summary to the provider.",
      source: "deterministic",
      state: "fallback",
    };
  }

  return {
    text: `Review the current change in condition for ${summary.sourceFacts.chiefComplaint.toLowerCase()} and confirm next steps.`,
    source: "template_fallback",
    state: "fallback",
  };
}

function buildFallbackProviderBrief(
  summary: SummaryOutput,
  keyPositives: SummaryDisplayListItem[],
  changedFromBaseline: SummaryDisplayListItem[],
  riskFactors: SummaryDisplayListItem[],
): string | null {
  const complaint = summary.sourceFacts.chiefComplaint.toLowerCase();
  const patient = summary.sourceFacts.patientName ? `${summary.sourceFacts.patientName}` : "This resident";
  const currentPicture = firstItemText(changedFromBaseline) ?? firstItemText(keyPositives);
  const riskContext = firstItemText(riskFactors);
  const decision = summary.clinicianAuthored.recommendation?.trim();

  const sentences = [
    `${patient} is being reviewed for ${complaint}.`,
    currentPicture,
    riskContext,
    decision ? `Decision needed: ${ensurePeriod(decision)}` : null,
  ].filter(isNonEmptyString);

  return sentences.length > 0 ? sentences.slice(0, 3).join(" ") : null;
}

function buildChartContextGroups(chartContext: SummaryOutput["chartContext"]): SummaryChartGroupView[] {
  return CHART_GROUP_METADATA.map(({ key, title }) => {
    const group = chartContext?.[key];
    return {
      key,
      title,
      items: dedupeListItems(group?.items ?? []),
      note: group?.note ?? (group?.availability === "unavailable" ? DEFAULT_CHART_NOTE : null),
      availability: group?.availability ?? "unavailable",
    };
  });
}

function derivePositiveFacts(summary: SummaryOutput): SummaryDisplayListItem[] {
  return summary.sourceFacts.answeredResponses
    .filter((item) => !isNegativeText(item.value) && !isBaselineLabel(item.label))
    .map((item) => ({ text: `${item.label}: ${item.value}`, source: "deterministic" as const }));
}

function deriveNegativeFacts(summary: SummaryOutput): SummaryDisplayListItem[] {
  return summary.sourceFacts.answeredResponses
    .filter((item) => isNegativeText(item.value))
    .map((item) => ({ text: `${item.label}: ${item.value}`, source: "deterministic" as const }));
}

function deriveChangedFacts(summary: SummaryOutput): SummaryDisplayListItem[] {
  return summary.sourceFacts.answeredResponses
    .filter((item) => isBaselineLabel(item.label))
    .map((item) => ({ text: `${item.label}: ${item.value}`, source: "deterministic" as const }));
}

function deriveRiskFactors(summary: SummaryOutput): SummaryDisplayListItem[] {
  return summary.sourceFacts.urgencySupportFacts
    .filter((item) => !/^priority:/i.test(item) && !/^prep mode:/i.test(item))
    .map((item) => ({ text: item, source: "deterministic" as const }));
}

function deriveMissingItems(summary: SummaryOutput): SummaryDisplayMissingItem[] {
  return summary.guardrails.missingCriticalData.map((item) => ({
    text: item.label,
    source: "deterministic" as const,
    severity: "blocking" as const,
  }));
}

function dedupeListItems(items: SummaryListItem[]): SummaryDisplayListItem[] {
  const seen = new Set<string>();
  const result: SummaryDisplayListItem[] = [];

  for (const item of items) {
    const text = item.text.trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ text, source: item.source });
    if (result.length >= MAX_LIST_ITEMS) break;
  }

  return result;
}

function dedupeMissingItems(items: SummaryMissingItem[]): SummaryDisplayMissingItem[] {
  const seen = new Set<string>();
  const result: SummaryDisplayMissingItem[] = [];

  for (const item of items) {
    const text = item.text.trim();
    if (!text) continue;
    const key = `${item.severity}:${text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ text, source: item.source, severity: item.severity });
    if (result.length >= MAX_LIST_ITEMS) break;
  }

  return result;
}

function firstItemText(items: SummaryDisplayListItem[]): string | null {
  return items[0]?.text ?? null;
}

function ensurePeriod(value: string): string {
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

function isBaselineLabel(label: string): boolean {
  return /(baseline|change|changed|worse than usual|different from usual)/i.test(label);
}

function isNegativeText(value: string): boolean {
  return /^(no|none|denies|negative|not present|without)\b/i.test(value.trim());
}

function isNonEmptyString(value: string | null | undefined): value is string {
  return Boolean(value && value.trim());
}
