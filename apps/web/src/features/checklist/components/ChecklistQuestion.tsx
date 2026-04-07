import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import type { ChecklistQuestionProps } from "../types/checklist.types";

const ehrStatusVariant: Record<string, "info" | "warning" | "error"> = {
  fresh: "info",
  stale: "warning",
  failed: "error",
};

const ehrStatusLabel: Record<string, string> = {
  fresh: "EHR",
  stale: "EHR (stale)",
  failed: "EHR (failed)",
};

export function ChecklistQuestion({
  id,
  text,
  type,
  required,
  options,
  ehrValue,
  ehrStatus = "fresh",
  value,
  onChange,
}: ChecklistQuestionProps) {
  const handleChange = (newValue: unknown) => {
    onChange(id, newValue);
  };

  // Seed default from EHR when no nurse response exists
  const effectiveValue = value != null && value !== "" ? value : (ehrValue ?? "");

  return (
    <div className="space-y-2 py-3">
      <div className="flex items-start gap-2">
        <label htmlFor={`q-${id}`} className="text-sm font-medium text-[hsl(var(--foreground))]">
          {text}
          {required && <span className="ml-1 text-red-500">*</span>}
        </label>
        {ehrValue != null && (
          <Badge variant={ehrStatusVariant[ehrStatus] ?? "info"} className="shrink-0 text-xs">
            {ehrStatusLabel[ehrStatus] ?? "EHR"}
          </Badge>
        )}
      </div>

      {type === "text" && (
        <Textarea
          id={`q-${id}`}
          value={typeof effectiveValue === "string" ? effectiveValue : ""}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="Enter response..."
          rows={2}
        />
      )}

      {type === "number" && (
        <Input
          id={`q-${id}`}
          type="number"
          value={
            typeof effectiveValue === "number"
              ? String(effectiveValue)
              : typeof effectiveValue === "string" && effectiveValue !== ""
                ? effectiveValue
                : ""
          }
          onChange={(e) => handleChange(e.target.value ? Number(e.target.value) : "")}
          placeholder="Enter value..."
        />
      )}

      {type === "boolean" && (
        <RadioGroup
          value={effectiveValue === true ? "yes" : effectiveValue === false ? "no" : ""}
          onValueChange={(v) => handleChange(v === "yes")}
          className="flex items-center gap-4"
          aria-labelledby={`q-${id}`}
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem value="yes" id={`q-${id}-yes`} />
            <label htmlFor={`q-${id}-yes`} className="text-sm text-[hsl(var(--muted-foreground))]">
              Yes
            </label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="no" id={`q-${id}-no`} />
            <label htmlFor={`q-${id}-no`} className="text-sm text-[hsl(var(--muted-foreground))]">
              No
            </label>
          </div>
        </RadioGroup>
      )}

      {type === "select" && options && (
        <RadioGroup
          value={typeof effectiveValue === "string" ? effectiveValue : ""}
          onValueChange={(v) => handleChange(v)}
          aria-labelledby={`q-${id}`}
        >
          {options.map((option) => (
            <div key={option} className="flex items-center gap-2">
              <RadioGroupItem value={option} id={`q-${id}-${option}`} />
              <label
                htmlFor={`q-${id}-${option}`}
                className="text-sm text-[hsl(var(--muted-foreground))]"
              >
                {option}
              </label>
            </div>
          ))}
        </RadioGroup>
      )}

      {type === "multi-select" && options && (
        <div className="space-y-2" role="group" aria-labelledby={`q-${id}`}>
          {options.map((option) => {
            const selected = Array.isArray(effectiveValue) ? effectiveValue : [];
            const isChecked = selected.includes(option);
            return (
              <div key={option} className="flex items-center gap-2">
                <Checkbox
                  id={`q-${id}-${option}`}
                  checked={isChecked}
                  onCheckedChange={(checked) => {
                    const next = checked
                      ? [...selected, option]
                      : selected.filter((v: string) => v !== option);
                    handleChange(next);
                  }}
                />
                <label
                  htmlFor={`q-${id}-${option}`}
                  className="text-sm text-[hsl(var(--muted-foreground))]"
                >
                  {option}
                </label>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
