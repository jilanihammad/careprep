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
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">{content}</p>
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
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-lg font-bold text-[hsl(var(--foreground))]">
          Pre-Call Summary
        </h2>
        <div className="flex items-center gap-2">
          <Badge variant={status === "final" ? "success" : "warning"}>
            {status === "final" ? "Final" : "Draft"}
          </Badge>
          <span className="text-xs text-[hsl(var(--muted-foreground))]">
            Generated {formatDateTime(generatedAt)}
          </span>
        </div>
      </div>

      <div className="space-y-3">
        <SectionCard title="Situation" content={situation} />
        <SectionCard title="Background" content={background} />
        <SectionCard title="Assessment" content={assessment} />
        <SectionCard title="Recommendation" content={recommendation} />
      </div>

      {nurseRecommendation && (
        <Card className="border-l-4 border-l-clinical">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Nurse Recommendation</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">
              {nurseRecommendation}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
