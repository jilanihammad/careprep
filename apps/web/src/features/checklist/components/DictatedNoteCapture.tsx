"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ChecklistExtractionSuggestion } from "@careprep/shared";

interface DictatedNoteCaptureProps {
  isExtracting: boolean;
  suggestions: ChecklistExtractionSuggestion[];
  errorMessage: string | null;
  onExtract: (transcript: string) => void;
  onApply: (suggestions: ChecklistExtractionSuggestion[]) => void;
}

export function DictatedNoteCapture({
  isExtracting,
  suggestions,
  errorMessage,
  onExtract,
  onApply,
}: DictatedNoteCaptureProps) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const resultsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedIds(new Set(suggestions.filter((item) => item.defaultSelected).map((item) => item.id)));
    if (suggestions.length > 0) {
      resultsRef.current?.focus();
    }
  }, [suggestions]);

  const selectedValid = useMemo(
    () =>
      suggestions.filter(
        (item) => selectedIds.has(item.id) && item.reviewStatus !== "invalid" && !item.validationError,
      ),
    [selectedIds, suggestions],
  );
  const groupedSuggestions = useMemo(() => {
    const groups = new Map<string, ChecklistExtractionSuggestion[]>();
    for (const suggestion of suggestions) {
      const section = suggestion.sectionTitle || "Checklist";
      groups.set(section, [...(groups.get(section) ?? []), suggestion]);
    }
    return [...groups.entries()].map(([sectionTitle, items]) => ({ sectionTitle, items }));
  }, [suggestions]);

  return (
    <section className="rounded-[1.5rem] border border-[hsl(var(--border)/0.84)] bg-[hsl(var(--card)/0.72)] p-4 shadow-card">
      <div className="flex flex-col gap-3 tablet:flex-row tablet:items-center tablet:justify-between">
        <div>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
            Dictated note
          </p>
          <h2 className="mt-1 text-xl font-semibold text-[hsl(var(--foreground))]">
            Turn bedside notes into suggested checklist answers.
          </h2>
          <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
            Paste or type a dictated note. CarePrep suggests answers for nurse review before saving.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={() => setOpen((value) => !value)} className="gap-2">
          <Mic className="h-4 w-4" />
          {open ? "Hide note" : "Add dictated note"}
        </Button>
      </div>

      {open ? (
        <div className="mt-4 space-y-4">
          <label className="grid gap-2 text-sm font-medium text-[hsl(var(--foreground))]">
            Nurse dictated note
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Example: No abdominal tenderness. Diarrhea started this morning. Last bowel movement was today at 0600."
              className="min-h-32 rounded-[1rem] border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--ring))]"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => onExtract(note)}
              disabled={note.trim().length < 3 || isExtracting}
              className="gap-2"
            >
              <Sparkles className="h-4 w-4" />
              {isExtracting ? "Extracting" : "Suggest answers"}
            </Button>
            <span className="text-sm text-[hsl(var(--muted-foreground))]" aria-live="polite">
              {isExtracting
                ? "Reading note..."
                : suggestions.length > 0
                  ? `${suggestions.length} suggestion${suggestions.length === 1 ? "" : "s"} ready`
                  : "No suggestions yet"}
            </span>
          </div>

          {errorMessage ? (
            <p className="rounded-[1rem] border border-[hsl(var(--destructive)/0.3)] bg-[hsl(var(--destructive)/0.1)] px-3 py-2 text-sm text-[hsl(var(--destructive))]">
              {errorMessage}
            </p>
          ) : null}

          {suggestions.length > 0 ? (
            <div
              ref={resultsRef}
              tabIndex={-1}
              className="space-y-3 outline-none"
              aria-live="polite"
              aria-label="Suggested checklist answers"
            >
              {groupedSuggestions.map((group) => (
                <div key={group.sectionTitle} className="space-y-2">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
                    {group.sectionTitle}
                  </p>
                  {group.items.map((suggestion) => {
                    const selectable = suggestion.reviewStatus !== "invalid" && !suggestion.validationError;
                    return (
                      <label
                        key={suggestion.id}
                        className="flex flex-col gap-3 rounded-[1.1rem] border border-[hsl(var(--border)/0.78)] bg-[hsl(var(--background)/0.7)] p-3 tablet:flex-row tablet:items-start"
                      >
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4"
                          checked={selectedIds.has(suggestion.id)}
                          disabled={!selectable}
                          onChange={(event) =>
                            setSelectedIds((current) => {
                              const next = new Set(current);
                              if (event.target.checked) next.add(suggestion.id);
                              else next.delete(suggestion.id);
                              return next;
                            })
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-[hsl(var(--foreground))]">
                            {suggestion.questionText}
                          </span>
                          <span className="mt-1 block text-sm text-[hsl(var(--foreground))]">
                            Suggested: {suggestion.displayValue}
                          </span>
                          <span className="mt-1 block text-xs leading-5 text-[hsl(var(--muted-foreground))]">
                            From note: {suggestion.sourceSpan}
                          </span>
                          {suggestion.replacesExisting ? (
                            <span className="mt-1 block text-xs text-[hsl(var(--warning))]">
                              Existing answer present; select this item to replace it.
                            </span>
                          ) : null}
                          {suggestion.validationError ? (
                            <span className="mt-1 block text-xs text-[hsl(var(--destructive))]">
                              {suggestion.validationError}
                            </span>
                          ) : null}
                        </span>
                        <Badge variant={suggestion.reviewStatus === "ready" ? "success" : "warning"}>
                          {suggestion.reviewStatus.replace("_", " ")}
                        </Badge>
                      </label>
                    );
                  })}
                </div>
              ))}
              <Button
                type="button"
                onClick={() => onApply(selectedValid)}
                disabled={selectedValid.length === 0}
              >
                Add selected answers ({selectedValid.length})
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
