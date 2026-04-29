"use client";

import { PhoneCall } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface ProviderResponseProps {
  value: string;
  onChange: (value: string) => void;
  isSaving: boolean;
  updatedAt: string | null;
  errorMessage?: string | null;
  onRetry?: () => void | Promise<void>;
}

export function ProviderResponse({
  value,
  onChange,
  isSaving,
  updatedAt,
  errorMessage,
  onRetry,
}: ProviderResponseProps) {
  return (
    <section className="rounded-[1.8rem] border border-[hsl(var(--border)/0.84)] bg-[hsl(var(--card)/0.78)] p-5 shadow-card">
      <div className="flex flex-col gap-3 tablet:flex-row tablet:items-start tablet:justify-between">
        <div>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
            After provider call
          </p>
          <h2 className="mt-2 flex items-center gap-2 font-heading text-2xl font-semibold text-[hsl(var(--foreground))]">
            <PhoneCall className="h-5 w-5 text-[hsl(var(--clinical))]" />
            Provider response / plan discussed
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">
            Document verbal guidance per facility policy. CarePrep records this as clinician-entered
            documentation, not order entry.
          </p>
        </div>
        <Badge variant={errorMessage ? "warning" : value.trim() ? "success" : "info"}>
          {isSaving ? "Saving" : errorMessage ? "Save failed" : value.trim() ? "Clinician-entered" : "Awaiting response"}
        </Badge>
      </div>

      <label className="mt-4 grid gap-2 text-sm font-medium text-[hsl(var(--foreground))]">
        Response or plan discussed
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Example: Dr. Lee advised monitor vitals q4h, hold bowel meds tonight, call back for fever or abdominal pain."
          className="min-h-28 rounded-[1.1rem] border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--ring))]"
        />
      </label>
      <p className="mt-2 text-xs text-[hsl(var(--muted-foreground))]" aria-live="polite">
        {isSaving
          ? "Saving provider response..."
          : errorMessage
            ? errorMessage
          : updatedAt
            ? `Saved ${new Date(updatedAt).toLocaleTimeString()}`
            : "No provider response documented yet."}
      </p>
      {errorMessage && onRetry ? (
        <Button type="button" size="sm" variant="outline" onClick={() => void onRetry()} className="mt-3">
          Retry save
        </Button>
      ) : null}
    </section>
  );
}
