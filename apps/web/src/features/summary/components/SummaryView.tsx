import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format-date";
import type { SummaryViewProps } from "../types/summary.types";

const SECTION_ACCENTS: Record<string, string> = {
  Situation: "border-l-4 border-l-blue-500",
  Background: "border-l-4 border-l-amber-500",
  Assessment: "border-l-4 border-l-emerald-500",
  Recommendation: "border-l-4 border-l-violet-500",
};

interface SectionCardProps {
  title: string;
  content: string;
}

function SectionCard({ title, content }: SectionCardProps) {
  return (
    <Card className={SECTION_ACCENTS[title] ?? ""}>
      <CardHeader className="pb-2">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
          SBAR section
        </p>
        <CardTitle className="text-2xl">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm leading-7 text-[hsl(var(--muted-foreground))]">{content}</p>
      </CardContent>
    </Card>
  );
}

export function SummaryView({
  situation,
  background,
  assessment,
  recommendation,
  nurseRecommendation,
  generatedAt,
  status,
}: SummaryViewProps) {
  return (
    <div className="space-y-4">
      <div className="hero-panel rounded-[1.8rem] p-5 tablet:p-6">
        <div className="flex flex-col gap-4 tablet:flex-row tablet:items-end tablet:justify-between">
          <div>
            <span className="eyebrow">Generated summary</span>
            <h2 className="mt-4 font-heading text-4xl font-semibold text-[hsl(var(--foreground))]">
              Pre-Call Summary
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[hsl(var(--muted-foreground))]">
              Review the synthesized SBAR narrative, validate its clarity, and add clinician
              recommendation before handoff.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
              {formatDateTime(generatedAt)}
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2">
          <Badge variant={status === "final" ? "success" : "warning"}>
            {status === "final" ? "Final" : "Draft"}
          </Badge>
        </div>
      </div>

      <div className="grid gap-4 desktop:grid-cols-2">
        <SectionCard title="Situation" content={situation} />
        <SectionCard title="Background" content={background} />
        <SectionCard title="Assessment" content={assessment} />
        <SectionCard title="Recommendation" content={recommendation} />
      </div>

      {nurseRecommendation && (
        <Card className="border-l-4 border-l-clinical">
          <CardHeader className="pb-2">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
              Clinician note
            </p>
            <CardTitle className="text-2xl">Nurse Recommendation</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-7 text-[hsl(var(--muted-foreground))]">
              {nurseRecommendation}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
