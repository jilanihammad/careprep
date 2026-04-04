import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SummaryViewProps } from "../types/summary.types";

interface SectionCardProps {
  title: string;
  content: string;
}

function SectionCard({ title, content }: SectionCardProps) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">{content}</p>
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
        <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">Pre-Call Summary</h2>
        <div className="flex items-center gap-2">
          <Badge variant={status === "final" ? "success" : "warning"}>
            {status === "final" ? "Final" : "Draft"}
          </Badge>
          <span className="text-xs text-gray-400 dark:text-gray-500">
            Generated {new Date(generatedAt).toLocaleString()}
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
        <Card className="border-blue-200 dark:border-blue-800">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Nurse Recommendation</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
              {nurseRecommendation}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
