"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ClipboardList,
  Copy,
  FileText,
  MessageSquareMore,
  RefreshCcw,
  Sparkles,
} from "lucide-react";
import { AiTrustNotice } from "@/components/ai-trust-notice";
import { getSummaryTrustState } from "@/lib/ai-trust";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateTime } from "@/lib/format-date";
import { NurseRecommendation } from "./NurseRecommendation";
import { ProviderResponse } from "./ProviderResponse";
import { buildSummaryViewModel } from "../lib/summary-view-model";
import type {
  SummaryCommunicationDraft,
  SummaryCommunicationSegment,
  SummaryContentSource,
  SummaryViewProps,
} from "../types/summary.types";

const DRAFT_ICONS = {
  sbar: ClipboardList,
  message: MessageSquareMore,
  chart: FileText,
} as const;

export function SummaryView({
  summary,
  recommendation,
  onRecommendationChange,
  providerResponse,
  onProviderResponseChange,
  isSavingRecommendation,
  isSavingProviderResponse,
  providerResponseError,
  onRetryProviderResponse,
  isGenerating,
  onGenerate,
}: SummaryViewProps) {
  const [copyState, setCopyState] = useState<string | null>(null);
  const model = buildSummaryViewModel(summary);
  const fallbackActive = summary.provenance.fallbackUsed;
  const trustState = getSummaryTrustState(summary.provenance);
  const generatedLabel = summary.provenance.generatedAt
    ? formatDateTime(summary.provenance.generatedAt)
    : "Not generated yet";

  async function copyDraft(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyState(key);
      window.setTimeout(() => setCopyState((current) => (current === key ? null : current)), 1800);
    } catch {
      setCopyState(`error:${key}`);
      window.setTimeout(() => setCopyState((current) => (current === `error:${key}` ? null : current)), 2200);
    }
  }

  return (
    <div className="space-y-6">
      <section className="hero-panel overflow-hidden rounded-[2rem] p-6 tablet:p-7">
        <div className="flex flex-col gap-5 desktop:flex-row desktop:items-start desktop:justify-between">
          <div className="max-w-3xl">
            <span className="eyebrow">
              <Sparkles className="h-3.5 w-3.5" />
              Summary V2 provider briefing
            </span>
            <h1 className="mt-4 font-heading text-4xl font-semibold text-[hsl(var(--foreground))] tablet:text-5xl">
              Brief the provider without reading the checklist back to them.
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[hsl(var(--muted-foreground))]">
              CarePrep should answer what changed, what matters now, and what decision the nurse
              needs from the provider while keeping the bedside facts visible.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {summary.sourceFacts.patientName ? <Badge variant="info">{summary.sourceFacts.patientName}</Badge> : null}
              {summary.sourceFacts.patientRoom ? <Badge variant="info">Room {summary.sourceFacts.patientRoom}</Badge> : null}
              {summary.sourceFacts.patientMrn ? <Badge variant="info">MRN {summary.sourceFacts.patientMrn}</Badge> : null}
              <Badge variant={summary.sourceFacts.priority === "STAT" ? "error" : summary.sourceFacts.priority === "URGENT" ? "warning" : "success"}>
                {summary.sourceFacts.priority.toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase())}
              </Badge>
            </div>
          </div>

          <div className="grid min-w-[17rem] gap-3 rounded-[1.5rem] border border-[hsl(var(--border)/0.82)] bg-[hsl(var(--card)/0.78)] p-4 shadow-card">
            <StatusLine label="Artifact state" value={formatState(summary.state)} />
            <StatusLine label="Generated" value={generatedLabel} />
            <StatusLine
              label="Runtime"
              value={
                summary.provenance.provider
                  ? `${summary.provenance.provider} · ${summary.provenance.model ?? "launch"}`
                  : "Standard drafting only"
              }
            />
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge variant={summary.state === "READY" ? "success" : "warning"}>
                {summary.state === "READY" ? "Artifact ready" : formatState(summary.state)}
              </Badge>
              <Badge variant={fallbackActive ? "warning" : "info"}>
                {fallbackActive ? "Standard drafting" : "AI assisted"}
              </Badge>
              <Badge variant="info">v{summary.provenance.version}</Badge>
            </div>
          </div>
        </div>
      </section>

      <AiTrustNotice
        title={trustState.title}
        description={trustState.description}
        tone={trustState.tone}
      />

      <section className="space-y-4">
        <Card className="overflow-hidden rounded-[1.8rem] border-[hsl(var(--border)/0.82)]">
          <CardHeader className="gap-3 border-b border-[hsl(var(--border)/0.72)] bg-[hsl(var(--card)/0.7)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
                  Provider briefing
                </p>
                <CardTitle className="mt-2 text-3xl">What the provider needs now</CardTitle>
              </div>
              {summary.state !== "READY" ? (
                <Button
                  onClick={onGenerate}
                  disabled={isGenerating || summary.state === "GENERATION_BLOCKED"}
                  className="min-h-[2.75rem] gap-2"
                >
                  <RefreshCcw className={`h-4 w-4 ${isGenerating ? "animate-spin" : ""}`} />
                  {isGenerating ? "Generating" : "Generate"}
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-5 p-5 tablet:p-6">
            {model.providerBrief ? (
              <>
                <div className="grid gap-4 desktop:grid-cols-[minmax(0,1.55fr)_minmax(18rem,0.9fr)]">
                  <NarrativePanel
                    text={model.providerBrief.text}
                    title="Provider brief"
                    subtitle="A concise provider-facing synthesis of the current concern."
                    source={model.providerBrief.source}
                    state={model.providerBrief.state}
                  />
                  <DecisionPanel
                    text={model.decisionNeeded?.text ?? "Clarify the question or recommendation for the provider before sending this summary."}
                    source={model.decisionNeeded?.source ?? "template_fallback"}
                    state={model.decisionNeeded?.state ?? "fallback"}
                  />
                </div>

                <div className="grid gap-4 tablet:grid-cols-2">
                  <InsightListCard
                    title="Key positives"
                    subtitle="Current bedside findings the provider should hear first."
                    items={model.keyPositives}
                    emptyText="No bedside positives were captured for this complaint."
                  />
                  <InsightListCard
                    title="Key negatives"
                    subtitle="Pertinent negatives already documented by the nurse."
                    items={model.keyNegatives}
                    emptyText="No pertinent negatives were documented yet."
                  />
                  <InsightListCard
                    title="Changed from baseline"
                    subtitle="What is different from the resident's usual status."
                    items={model.changedFromBaseline}
                    emptyText="No baseline delta has been documented yet."
                  />
                  <InsightListCard
                    title="Relevant risk context"
                    subtitle="Complaint-specific factors that may change urgency or plan."
                    items={model.riskFactors}
                    emptyText="No extra risk context is available from the current bedside packet."
                  />
                </div>

                <div className="grid gap-4 desktop:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.85fr)]">
                  <ChartContextCard groups={model.chartContext} />
                  <MissingDataCard items={model.missingCriticalData} />
                </div>
              </>
            ) : (
              <>
                <EmptySynthesisState
                  state={summary.state}
                  onGenerate={onGenerate}
                  isGenerating={isGenerating}
                />
                {summary.state === "GENERATION_BLOCKED" ? (
                  <MissingDataCard items={model.missingCriticalData} />
                ) : null}
              </>
            )}
          </CardContent>
        </Card>

        <NurseRecommendation
          value={recommendation}
          onChange={onRecommendationChange}
          isSaving={isSavingRecommendation}
        />
      </section>

      <ProviderResponse
        value={providerResponse ?? ""}
        onChange={onProviderResponseChange ?? (() => undefined)}
        isSaving={isSavingProviderResponse ?? false}
        updatedAt={summary.clinicianAuthored.providerResponse?.updatedAt ?? null}
        errorMessage={providerResponseError}
        onRetry={onRetryProviderResponse}
      />

      {summary.communication ? (
        <section className="rounded-[1.9rem] border border-[hsl(var(--border)/0.84)] bg-[hsl(var(--card)/0.76)] p-4 tablet:p-5">
          <div className="flex flex-col gap-2 border-b border-[hsl(var(--border)/0.72)] pb-4">
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
              Communication outputs
            </p>
            <h2 className="font-heading text-3xl font-semibold text-[hsl(var(--foreground))]">
              Provider-ready drafts
            </h2>
            <p className="max-w-2xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">
              These are the channel-specific versions of the same provider briefing. They reuse the
              latest clinician-authored recommendation without forcing another generation pass.
            </p>
          </div>

          <Tabs defaultValue="sbar" className="mt-4">
            <TabsList className="grid h-auto w-full grid-cols-3 gap-2 rounded-[1rem] bg-[hsl(var(--muted)/0.28)] p-1">
              <TabsTrigger value="sbar">Call SBAR</TabsTrigger>
              <TabsTrigger value="message">Message</TabsTrigger>
              <TabsTrigger value="chart">Chart note</TabsTrigger>
            </TabsList>

            <TabsContent value="sbar">
              <DraftPanel
                id="sbar"
                draft={summary.communication.sbar}
                copyState={copyState}
                onCopy={copyDraft}
              />
            </TabsContent>
            <TabsContent value="message">
              <DraftPanel
                id="message"
                draft={summary.communication.messageDraft ?? summary.communication.sbar}
                copyState={copyState}
                onCopy={copyDraft}
              />
            </TabsContent>
            <TabsContent value="chart">
              <DraftPanel
                id="chart"
                draft={summary.communication.chartNoteDraft ?? summary.communication.sbar}
                copyState={copyState}
                onCopy={copyDraft}
              />
            </TabsContent>
          </Tabs>
        </section>
      ) : null}
    </div>
  );
}

function DraftPanel({
  id,
  draft,
  copyState,
  onCopy,
}: {
  id: string;
  draft: SummaryCommunicationDraft;
  copyState: string | null;
  onCopy: (id: string, text: string) => void;
}) {
  const Icon = DRAFT_ICONS[id as keyof typeof DRAFT_ICONS] ?? ClipboardList;

  return (
    <Card className="mt-3 rounded-[1.5rem] border-[hsl(var(--border)/0.82)]">
      <CardHeader className="flex flex-col gap-3 border-b border-[hsl(var(--border)/0.72)] bg-[hsl(var(--card)/0.55)] tablet:flex-row tablet:items-start tablet:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
            <Icon className="h-4 w-4" />
            Communication draft
          </div>
          <CardTitle className="text-2xl">{draft.label}</CardTitle>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={draft.state === "generated" ? "info" : "warning"}>
            {draft.state === "generated" ? "AI-assisted" : "Standard draft"}
          </Badge>
          <Button variant="outline" size="sm" onClick={() => onCopy(id, draft.text)} className="gap-1.5">
            <Copy className="h-3.5 w-3.5" />
            {copyState === id ? "Copied" : copyState === `error:${id}` ? "Copy failed" : "Copy"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-5">
        <div className="grid gap-3">
          {draft.segments.map((segment) => (
            <SegmentCard key={`${draft.label}-${segment.key}`} segment={segment} />
          ))}
        </div>
        <div className="rounded-[1.3rem] border border-[hsl(var(--border)/0.72)] bg-[hsl(var(--background))] p-4">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
            Combined draft text
          </p>
          <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-7 text-[hsl(var(--foreground))]">
            {draft.text}
          </pre>
        </div>
      </CardContent>
    </Card>
  );
}

function SegmentCard({ segment }: { segment: SummaryCommunicationSegment }) {
  return (
    <div className="rounded-[1.2rem] border border-[hsl(var(--border)/0.72)] bg-[hsl(var(--background)/0.72)] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-[hsl(var(--muted-foreground))]">
          {segment.label}
        </p>
        <Badge variant={segment.source === "clinician_authored" ? "success" : segment.source === "template_fallback" ? "warning" : "info"}>
          {segment.source === "clinician_authored" ? "Clinician" : segment.source === "template_fallback" ? "Template" : "AI draft"}
        </Badge>
      </div>
      <p className="mt-3 text-sm leading-7 text-[hsl(var(--foreground))]">{segment.text}</p>
    </div>
  );
}

function NarrativePanel({
  text,
  title,
  subtitle,
  source,
  state,
}: {
  text: string;
  title: string;
  subtitle: string;
  source: SummaryContentSource;
  state: "generated" | "fallback" | "omitted";
}) {
  return (
    <div className="rounded-[1.5rem] border border-[hsl(var(--border)/0.72)] bg-[linear-gradient(135deg,hsl(var(--background)),hsl(var(--card)/0.85))] p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
            Primary narrative
          </p>
          <p className="mt-2 font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
            {title}
          </p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">{subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SourceBadge source={source} />
          <Badge variant={state === "generated" ? "info" : "warning"}>
            {state === "generated" ? "Ready to send" : "Standard draft"}
          </Badge>
        </div>
      </div>
      <p className="mt-4 text-base leading-8 text-[hsl(var(--foreground))]">{text}</p>
    </div>
  );
}

function DecisionPanel({
  text,
  source,
  state,
}: {
  text: string;
  source: SummaryContentSource;
  state: "generated" | "fallback" | "omitted";
}) {
  return (
    <div className="rounded-[1.5rem] border border-[hsl(var(--border)/0.72)] bg-[hsl(var(--background)/0.76)] p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
            Decision needed
          </p>
          <p className="mt-2 font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
            What the nurse is asking the provider to decide
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SourceBadge source={source} />
          <Badge variant={state === "generated" ? "success" : "warning"}>
            {state === "generated" ? "Action ready" : "Needs review"}
          </Badge>
        </div>
      </div>
      <p className="mt-4 text-sm leading-7 text-[hsl(var(--foreground))]">{text}</p>
    </div>
  );
}

function InsightListCard({
  title,
  subtitle,
  items,
  emptyText,
}: {
  title: string;
  subtitle: string;
  items: Array<{ text: string; source: SummaryContentSource }>;
  emptyText: string;
}) {
  return (
    <div className="rounded-[1.4rem] border border-[hsl(var(--border)/0.72)] bg-[hsl(var(--background)/0.76)] p-4">
      <div className="space-y-1">
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
          {title}
        </p>
        <p className="text-sm leading-6 text-[hsl(var(--muted-foreground))]">{subtitle}</p>
      </div>
      <ul className="mt-4 space-y-3">
        {items.length > 0 ? (
          items.map((item) => (
            <li key={`${title}-${item.text}`} className="rounded-[1rem] border border-[hsl(var(--border)/0.68)] px-4 py-3">
              <p className="text-sm leading-6 text-[hsl(var(--foreground))]">{item.text}</p>
            </li>
          ))
        ) : (
          <li className="rounded-[1rem] border border-dashed border-[hsl(var(--border)/0.72)] px-4 py-3 text-sm leading-6 text-[hsl(var(--muted-foreground))]">
            {emptyText}
          </li>
        )}
      </ul>
    </div>
  );
}

function ChartContextCard({
  groups,
}: {
  groups: ReturnType<typeof buildSummaryViewModel>["chartContext"];
}) {
  const populatedGroups = groups.filter((group) => group.items.length > 0 || group.note);

  return (
    <div className="rounded-[1.5rem] border border-[hsl(var(--border)/0.72)] bg-[hsl(var(--background)/0.76)] p-5">
      <div className="space-y-2">
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
          Relevant chart context
        </p>
        <p className="font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
          Chart details the provider will ask for next
        </p>
        <p className="max-w-3xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">
          This section is intentionally filtered by complaint. It should surface only the chart
          context that helps the provider interpret the bedside change.
        </p>
      </div>

      <div className="mt-4 grid gap-3 tablet:grid-cols-2">
        {populatedGroups.length > 0 ? (
          populatedGroups.map((group) => (
            <div key={group.key} className="rounded-[1.15rem] border border-[hsl(var(--border)/0.68)] bg-[hsl(var(--background)/0.74)] p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-[hsl(var(--muted-foreground))]">
                  {group.title}
                </p>
                <Badge variant={group.availability === "available" ? "info" : "warning"}>
                  {group.availability === "available" ? "Available" : "Awaiting EHR"}
                </Badge>
              </div>
              {group.items.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {group.items.map((item) => (
                    <li key={`${group.key}-${item.text}`} className="text-sm leading-6 text-[hsl(var(--foreground))]">
                      {item.text}
                    </li>
                  ))}
                </ul>
              ) : null}
              {group.note ? (
                <p className="mt-3 text-sm leading-6 text-[hsl(var(--muted-foreground))]">{group.note}</p>
              ) : null}
            </div>
          ))
        ) : (
          <div className="rounded-[1.15rem] border border-dashed border-[hsl(var(--border)/0.72)] bg-[hsl(var(--background)/0.74)] p-4 text-sm leading-6 text-[hsl(var(--muted-foreground))]">
            No chart context has been mapped for this summary yet.
          </div>
        )}
      </div>
    </div>
  );
}

function MissingDataCard({
  items,
}: {
  items: ReturnType<typeof buildSummaryViewModel>["missingCriticalData"];
}) {
  const blocking = items.some((item) => item.severity === "blocking");
  const toneStyles = blocking
    ? "border-[hsl(var(--warning)/0.28)] bg-[hsl(var(--warning)/0.11)]"
    : "border-[hsl(var(--primary)/0.16)] bg-[hsl(var(--primary-soft)/0.24)]";

  return (
    <div className={`rounded-[1.4rem] border p-4 ${toneStyles}`}>
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[hsl(var(--background)/0.7)]">
          <AlertTriangle className="h-4.5 w-4.5 text-[hsl(var(--foreground))]" />
        </div>
        <div className="space-y-2">
          <p className="font-heading text-xl font-semibold text-[hsl(var(--foreground))]">
            Missing before calling
          </p>
          <p className="text-sm leading-6 text-[hsl(var(--muted-foreground))]">
            CarePrep should make data gaps obvious before the nurse places the call.
          </p>
        </div>
      </div>
      <ul className="mt-4 space-y-2 text-sm leading-6 text-[hsl(var(--foreground))]">
        {items.length > 0 ? (
          items.map((item) => (
            <li key={`missing-${item.text}`} className="rounded-[0.95rem] bg-[hsl(var(--background)/0.68)] px-3 py-2">
              <div className="flex items-start justify-between gap-3">
                <span>{item.text}</span>
                <Badge variant={item.severity === "blocking" ? "error" : item.severity === "important" ? "warning" : "info"}>
                  {item.severity}
                </Badge>
              </div>
            </li>
          ))
        ) : (
          <li className="rounded-[0.95rem] bg-[hsl(var(--background)/0.68)] px-3 py-2">
            No missing critical data is currently blocking the call.
          </li>
        )}
      </ul>
    </div>
  );
}

function EmptySynthesisState({
  state,
  onGenerate,
  isGenerating,
}: {
  state: SummaryViewProps["summary"]["state"];
  onGenerate: () => void;
  isGenerating: boolean;
}) {
  const blocked = state === "GENERATION_BLOCKED";

  return (
    <div className="rounded-[1.5rem] border border-dashed border-[hsl(var(--border)/0.84)] bg-[hsl(var(--background)/0.72)] p-5">
      <p className="text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
        Summary lifecycle
      </p>
      <p className="mt-3 font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
        {blocked ? "Generation blocked by guardrails" : isGenerating ? "Generating synthesis" : "No artifact yet"}
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-7 text-[hsl(var(--muted-foreground))]">
        {blocked
          ? "Complete the critical blocker items from the checklist or record an override before generating the summary."
          : "The canonical synthesis artifact has not been created yet. Generate it from the current saved checklist responses."}
      </p>
      {!blocked ? (
        <Button onClick={onGenerate} disabled={isGenerating} className="mt-5 min-h-[2.75rem] gap-2">
          <RefreshCcw className={`h-4 w-4 ${isGenerating ? "animate-spin" : ""}`} />
          {isGenerating ? "Generating" : "Generate synthesis"}
        </Button>
      ) : null}
    </div>
  );
}

function StatusLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-[hsl(var(--muted-foreground))]">{label}</span>
      <span className="text-right text-[hsl(var(--foreground))]">{value}</span>
    </div>
  );
}

function SourceBadge({ source }: { source: SummaryContentSource }) {
  const label =
    source === "ai_generated"
      ? "AI draft"
      : source === "clinician_authored"
        ? "Clinician"
        : source === "template_fallback"
          ? "Standard"
          : "Structured";
  return (
    <Badge
      variant={
        source === "clinician_authored"
          ? "success"
          : source === "template_fallback"
            ? "warning"
            : "info"
      }
    >
      {label}
    </Badge>
  );
}

function formatState(state: SummaryViewProps["summary"]["state"]) {
  return state
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}
