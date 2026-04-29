"use client";

import { useState } from "react";
import { CheckCircle2, ListChecks, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FollowUpTask, FollowUpTaskSuggestion } from "@careprep/shared";

interface FollowUpTasksPanelProps {
  patientId: string | undefined;
  tasks: FollowUpTask[];
  suggestions: FollowUpTaskSuggestion[];
  isLoading: boolean;
  isCreating: boolean;
  isCompleting: boolean;
  onCreate: (input: {
    title: string;
    description?: string | null;
    dueAt?: string | null;
    priority: "ROUTINE" | "URGENT";
    source: FollowUpTask["source"];
    sourceDetail?: string | null;
  }) => void;
  onComplete: (taskId: string) => void;
}

export function FollowUpTasksPanel({
  patientId,
  tasks,
  suggestions,
  isLoading,
  isCreating,
  isCompleting,
  onCreate,
  onComplete,
}: FollowUpTasksPanelProps) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<"ROUTINE" | "URGENT">("ROUTINE");

  function submitManual() {
    if (!title.trim() || !patientId) return;
    onCreate({
      title: title.trim(),
      priority,
      source: "MANUAL",
    });
    setTitle("");
    setPriority("ROUTINE");
  }

  return (
    <section className="rounded-[1.8rem] border border-[hsl(var(--border)/0.84)] bg-[hsl(var(--card)/0.78)] p-5 shadow-card">
      <div className="flex flex-col gap-3 tablet:flex-row tablet:items-center tablet:justify-between">
        <div>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
            Closed-loop follow-up
          </p>
          <h2 className="mt-2 flex items-center gap-2 font-heading text-2xl font-semibold">
            <ListChecks className="h-5 w-5 text-[hsl(var(--primary))]" />
            Follow-up tasks
          </h2>
          <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
            Create nurse-owned follow-ups after provider communication. Suggestions stay inactive
            until accepted.
          </p>
        </div>
        <Badge variant={tasks.length > 0 ? "warning" : "success"}>
          {isLoading ? "Loading" : `${tasks.length} open`}
        </Badge>
      </div>

      <div className="mt-4 grid gap-3 rounded-[1.2rem] border border-[hsl(var(--border)/0.72)] bg-[hsl(var(--background)/0.64)] p-3 tablet:grid-cols-[minmax(0,1fr)_auto_auto]">
        <label className="sr-only" htmlFor="follow-up-title">
          Follow-up task title
        </label>
        <input
          id="follow-up-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Add follow-up task..."
          className="min-h-[2.75rem] rounded-[0.9rem] border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 text-sm"
        />
        <select
          value={priority}
          onChange={(event) => setPriority(event.target.value as "ROUTINE" | "URGENT")}
          className="min-h-[2.75rem] rounded-[0.9rem] border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 text-sm"
          aria-label="Task priority"
        >
          <option value="ROUTINE">Routine</option>
          <option value="URGENT">Urgent</option>
        </select>
        <Button type="button" onClick={submitManual} disabled={!title.trim() || !patientId || isCreating} className="gap-2">
          <Plus className="h-4 w-4" />
          Add task
        </Button>
      </div>

      <div className="mt-4 space-y-2">
        {tasks.length === 0 ? (
          <p className="rounded-[1rem] border border-dashed border-[hsl(var(--border))] p-4 text-sm text-[hsl(var(--muted-foreground))]">
            No open follow-up tasks for this session yet.
          </p>
        ) : (
          tasks.map((task) => (
            <div key={task.id} className="flex flex-col gap-3 rounded-[1rem] border border-[hsl(var(--border)/0.72)] p-3 tablet:flex-row tablet:items-center tablet:justify-between">
              <div>
                <p className="font-medium text-[hsl(var(--foreground))]">{task.title}</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  {task.priority.toLowerCase()} · {task.source.replaceAll("_", " ").toLowerCase()}
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => onComplete(task.id)} disabled={isCompleting} className="gap-2">
                <CheckCircle2 className="h-4 w-4" />
                Complete
              </Button>
            </div>
          ))
        )}
      </div>

      {suggestions.length > 0 ? (
        <div className="mt-5 space-y-2">
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
            Suggested follow-ups
          </p>
          {suggestions.map((suggestion) => (
            <div key={suggestion.id} className="flex flex-col gap-3 rounded-[1rem] border border-[hsl(var(--border)/0.72)] p-3 tablet:flex-row tablet:items-center tablet:justify-between">
              <div>
                <p className="font-medium">{suggestion.title}</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">{suggestion.rationale}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!patientId || isCreating}
                onClick={() =>
                  onCreate({
                    title: suggestion.title,
                    description: suggestion.description,
                    dueAt: suggestion.dueAt,
                    priority: suggestion.priority,
                    source: suggestion.source,
                    sourceDetail: suggestion.rationale,
                  })
                }
              >
                Create task
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
