import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import type { NurseRecommendationProps } from "../types/summary.types";

export function NurseRecommendation({ value, onChange, isSaving }: NurseRecommendationProps) {
  return (
    <div className="hero-panel rounded-[1.8rem] p-5 tablet:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <label
            htmlFor="nurse-recommendation"
            className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]"
          >
            Clinician-authored recommendation
          </label>
          <p className="mt-2 text-sm leading-6 text-[hsl(var(--muted-foreground))]">
            This field is never model-authored. Provider drafts will reuse the latest saved
            recommendation.
          </p>
        </div>
        <Badge variant={value.trim() ? "success" : "warning"}>
          {isSaving ? "Saving" : value.trim() ? "Saved" : "Awaiting input"}
        </Badge>
      </div>
      <Textarea
        id="nurse-recommendation"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Enter the recommendation or ask you want the provider to address..."
        rows={4}
        className="mt-4 text-base"
      />
    </div>
  );
}
