import { Textarea } from "@/components/ui/textarea";
import type { NurseRecommendationProps } from "../types/summary.types";

export function NurseRecommendation({ value, onChange }: NurseRecommendationProps) {
  return (
    <div className="space-y-2">
      <label
        htmlFor="nurse-recommendation"
        className="text-sm font-semibold text-gray-900 dark:text-gray-100"
      >
        Nurse Recommendation
      </label>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Add your clinical observations and recommendations for the provider.
      </p>
      <Textarea
        id="nurse-recommendation"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Enter your recommendation..."
        rows={4}
        className="text-base"
      />
    </div>
  );
}
