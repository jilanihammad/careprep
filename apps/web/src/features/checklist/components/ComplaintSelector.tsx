"use client";

import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useComplaintCategories, type ComplaintCategory } from "../hooks/useComplaintCategories";

interface ComplaintSelectorProps {
  selected: string | null;
  onSelect: (category: ComplaintCategory) => void;
}

export function ComplaintSelector({ selected, onSelect }: ComplaintSelectorProps) {
  const { data: categories, isLoading, error } = useComplaintCategories();

  if (isLoading) {
    return (
      <div className="flex min-h-[120px] items-center justify-center">
        <Spinner size="md" />
      </div>
    );
  }

  if (error) {
    return (
      <p className="text-sm text-red-600 dark:text-red-400">Failed to load complaint categories.</p>
    );
  }

  if (!categories || categories.length === 0) {
    return (
      <p className="text-sm text-[hsl(var(--muted-foreground))]">No complaint categories available.</p>
    );
  }

  // Separate "OTHER" to pin it last with distinct styling
  const mainCategories = categories.filter((c) => c.label !== "Other");
  const otherCategory = categories.find((c) => c.label === "Other");

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 tablet:grid-cols-4">
        {mainCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelect(cat)}
            className={cn(
              "flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center transition-all",
              selected === cat.id
                ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.08)] text-[hsl(var(--primary))] ring-1 ring-[hsl(var(--primary))]"
                : "border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--foreground))] hover:border-[hsl(var(--primary)/0.3)] hover:bg-[hsl(var(--muted))]",
            )}
          >
            <span className="text-xs font-medium leading-tight">{cat.label}</span>
          </button>
        ))}
      </div>
      {otherCategory && (
        <button
          type="button"
          onClick={() => onSelect(otherCategory)}
          className={cn(
            "flex w-full items-center justify-center rounded-xl border-2 border-dashed p-3 text-sm font-medium transition-all",
            selected === otherCategory.id
              ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.08)] text-[hsl(var(--primary))]"
              : "border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))] hover:border-[hsl(var(--primary)/0.3)] hover:text-[hsl(var(--foreground))]",
          )}
        >
          Other / General Assessment
        </button>
      )}
    </div>
  );
}
