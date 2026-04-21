"use client";

import { useState } from "react";
import { AlertTriangle, Bot, ClipboardList, Copy, FileText, MessageSquareMore, RefreshCcw, ShieldCheck, Sparkles } from "lucide-react";
import { AiTrustNotice } from "@/components/ai-trust-notice";
import { getSummaryTrustState } from "@/lib/ai-trust";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateTime } from "@/lib/format-date";
import { NurseRecommendation } from "./NurseRecommendation";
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
  isSavingRecommendation,
  isGenerating,
  onGenerate,
}: SummaryViewProps) {
  const [copyState, setCopyState] = useState<string | null>(null);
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
              Launch clinical synthesis
            </span>
            <h1 className="mt-4 font-heading text-4xl font-semibold text-[hsl(var(--foreground))] tablet:text-5xl">
              Provider prep for {summary.sourceFacts.chiefComplaint}
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[hsl(var(--muted-foreground))]">
              Deterministic findings stay visible, clinician recommendation stays editable, and AI
              only shapes the narrative and provider-facing drafts.
            </p>
          </div>

          <div className="grid min-w-[17rem] gap-3 rounded-[1.5rem] border border-[hsl(var(--border)/0.82)] bg-[hsl(var(--card)/0.78)] p-4 shadow-card">
            <StatusLine label="Artifact state" value={formatState(summary.state)} />
            <StatusLine label="Generated" value={generatedLabel} />
            <StatusLine
              label="Runtime"
              value={
                summary.provenance.provider
                  ? `${summary.provenance.provider} · ${summary.provenance.model ?? "launch"}`
                  : "Deterministic only"
              }
            />
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge variant={summary.state === "READY" ? "success" : "warning"}>
                {summary.state === "READY" ? "Artifact ready" : formatState(summary.state)}
              </Badge>
              <Badge variant={fallbackActive ? "warning" : "info"}>
                {fallbackActive ? "Fallback active" : "AI assisted"}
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

      <section className="grid gap-4 desktop:grid-cols-[1.35fr_0.95fr]">
        <Card className="overflow-hidden rounded-[1.8rem] border-[hsl(var(--border)/0.82)]">
          <CardHeader className="gap-3 border-b border-[hsl(var(--border)/0.72)] bg-[hsl(var(--card)/0.7)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
                  Primary synthesis
                </p>
                <CardTitle className="mt-2 text-3xl">What matters now</CardTitle>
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
            {summary.clinicalSynthesis ? (
              <>
                <NarrativePanel
                  text={summary.clinicalSynthesis.conciseNarrative.text}
                  label="AI-generated synthesis"
                  source={summary.clinicalSynthesis.conciseNarrative.source}
                />
                <div className="grid gap-4 tablet:grid-cols-2">
                  <FactListCard
                    title="Key findings"
                    subtitle="Deterministic facts phrased for a provider."
                    items={summary.clinicalSynthesis.keyFindings.items}
                  />
                  <FactListCard
                    title="Urgency rationale"
                    subtitle="Why this call matters now."
                    items={summary.clinicalSynthesis.urgencyRationale.items}
                  />
                </div>
              </>
            ) : (
              <EmptySynthesisState
                state={summary.state}
                onGenerate={onGenerate}
                isGenerating={isGenerating}
              />
            )}

            <div className="grid gap-4 tablet:grid-cols-2">
              <GuardrailCard
                title="Missing critical data"
                tone={summary.guardrails.missingCriticalData.length > 0 ? "warning" : "calm"}
                icon={AlertTriangle}
                helper="Deterministic guardrail output from the readiness engine."
                items={
                  summary.guardrails.missingCriticalData.length > 0
                    ? summary.guardrails.missingCriticalData.map((item) => item.label)
                    : ["No missing critical data at the time of summary review."]
                }
              />
              <GuardrailCard
                title="Deterministic context"
                tone={summary.guardrails.warnings.length > 0 ? "neutral" : "calm"}
                icon={ShieldCheck}
                helper="Known facts the app assembled before any generation."
                items={
                  summary.sourceFacts.urgencySupportFacts.length > 0
                    ? summary.sourceFacts.urgencySupportFacts
                    : ["No additional urgency support facts were assembled."]
                }
              />
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <NurseRecommendation
            value={recommendation}
            onChange={onRecommendationChange}
            isSaving={isSavingRecommendation}
          />

          <Card className="rounded-[1.8rem] border-[hsl(var(--border)/0.82)]">
            <CardHeader className="pb-3">
              <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
                Provenance
              </p>
              <CardTitle className="text-2xl">Trust boundaries</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-[hsl(var(--muted-foreground))]">
              <BoundaryRow
                icon={Bot}
                label="AI-generated wording"
                body="Narrative compression and provider-ready phrasing only."
              />
              <BoundaryRow
                icon={ShieldCheck}
                label="Deterministic facts"
                body="Missing critical data, readiness status, and assembled bedside facts."
              />
              <BoundaryRow
                icon={ClipboardList}
                label="Clinician-authored"
                body={
                  recommendation
                    ? "Recommendation is clinician-authored and currently present in the drafts."
                    : "Recommendation is still awaiting clinician input."
                }
              />
            </CardContent>
          </Card>
        </div>
      </section>

      {summary.communication ? (
        <section className="rounded-[1.9rem] border border-[hsl(var(--border)/0.84)] bg-[hsl(var(--card)/0.76)] p-4 tablet:p-5">
          <div className="flex flex-col gap-2 border-b border-[hsl(var(--border)/0.72)] pb-4">
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
              Secondary outputs
            </p>
            <h2 className="font-heading text-3xl font-semibold text-[hsl(var(--foreground))]">
              Provider-ready drafts
            </h2>
            <p className="max-w-2xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">
              Each draft keeps provenance visible and uses the current clinician recommendation
              without requiring another AI pass.
            </p>
          </div>

          <Tabs defaultValue="sbar" className="mt-4">
            <TabsList className="grid h-auto w-full grid-cols-3 gap-2 rounded-[1rem] bg-[hsl(var(--muted)/0.28)] p-1">
              <TabsTrigger value="sbar">SBAR</TabsTrigger>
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
            {draft.label}
          </div>
          <CardTitle className="text-2xl">{draft.label}</CardTitle>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={draft.state === "generated" ? "info" : "warning"}>
            {draft.state === "generated" ? "AI phrasing" : "Template fallback"}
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
        <SourceBadge source={segment.source} />
      </div>
      <p className="mt-3 text-sm leading-7 text-[hsl(var(--foreground))]">{segment.text}</p>
    </div>
  );
}

function NarrativePanel({
  text,
  label,
  source,
}: {
  text: string;
  label: string;
  source: SummaryContentSource;
}) {
  return (
    <div className="rounded-[1.5rem] border border-[hsl(var(--border)/0.72)] bg-[linear-gradient(135deg,hsl(var(--background)),hsl(var(--card)/0.85))] p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
            Primary narrative
          </p>
          <p className="mt-2 font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
            {label}
          </p>
        </div>
        <SourceBadge source={source} />
      </div>
      <p className="mt-4 text-base leading-8 text-[hsl(var(--foreground))]">{text}</p>
    </div>
  );
}

function FactListCard({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle: string;
  items: Array<{ text: string; source: SummaryContentSource }>;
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
        {items.map((item) => (
          <li key={`${title}-${item.text}`} className="rounded-[1rem] border border-[hsl(var(--border)/0.68)] px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm leading-6 text-[hsl(var(--foreground))]">{item.text}</p>
              <SourceBadge source={item.source} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GuardrailCard({
  title,
  helper,
  items,
  tone,
  icon: Icon,
}: {
  title: string;
  helper: string;
  items: string[];
  tone: "warning" | "neutral" | "calm";
  icon: typeof AlertTriangle;
}) {
  const toneStyles =
    tone === "warning"
      ? "border-[hsl(var(--warning)/0.28)] bg-[hsl(var(--warning)/0.11)]"
      : tone === "neutral"
        ? "border-[hsl(var(--border)/0.72)] bg-[hsl(var(--card)/0.72)]"
        : "border-[hsl(var(--primary)/0.16)] bg-[hsl(var(--primary-soft)/0.24)]";

  return (
    <div className={`rounded-[1.4rem] border p-4 ${toneStyles}`}>
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[hsl(var(--background)/0.7)]">
          <Icon className="h-4.5 w-4.5 text-[hsl(var(--foreground))]" />
        </div>
        <div className="space-y-2">
          <p className="font-heading text-xl font-semibold text-[hsl(var(--foreground))]">{title}</p>
          <p className="text-sm leading-6 text-[hsl(var(--muted-foreground))]">{helper}</p>
        </div>
      </div>
      <ul className="mt-4 space-y-2 text-sm leading-6 text-[hsl(var(--foreground))]">
        {items.map((item) => (
          <li key={`${title}-${item}`} className="rounded-[0.95rem] bg-[hsl(var(--background)/0.68)] px-3 py-2">
            {item}
          </li>
        ))}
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

function BoundaryRow({
  icon: Icon,
  label,
  body,
}: {
  icon: typeof Bot;
  label: string;
  body: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-[1rem] border border-[hsl(var(--border)/0.72)] bg-[hsl(var(--background)/0.7)] px-4 py-3">
      <Icon className="mt-0.5 h-4.5 w-4.5 text-[hsl(var(--foreground))]" />
      <div>
        <p className="font-medium text-[hsl(var(--foreground))]">{label}</p>
        <p className="mt-1 text-sm leading-6">{body}</p>
      </div>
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
      ? "AI"
      : source === "clinician_authored"
        ? "Clinician"
        : source === "template_fallback"
          ? "Fallback"
          : "Deterministic";
  return <Badge variant="info">{label}</Badge>;
}

function formatState(state: SummaryViewProps["summary"]["state"]) {
  return state
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}
