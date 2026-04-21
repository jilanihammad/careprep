import { Textarea } from "@/components/ui/textarea";
import type { NurseRecommendationProps } from "../types/summary.types";

export function NurseRecommendation({ value, onChange }: NurseRecommendationProps) {
  return (
    <div className="hero-panel rounded-[1.8rem] p-5 tablet:p-6">
      <label
        htmlFor="nurse-recommendation"
        className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]"
      >
        Nurse Recommendation
      </label>
      <p className="mt-2 text-sm leading-6 text-[hsl(var(--muted-foreground))]">
        Add your clinical observations and recommendations for the provider.
      </p>
      <Textarea
        id="nurse-recommendation"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Enter your recommendation..."
        rows={4}
        className="mt-4 text-base"
      />
    </div>
  );
}
