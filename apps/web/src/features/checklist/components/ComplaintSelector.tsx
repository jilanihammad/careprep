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
      <p className="text-sm text-gray-500 dark:text-gray-400">No complaint categories available.</p>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-3 tablet:grid-cols-4 desktop:grid-cols-5">
      {categories.map((cat) => (
        <button
          key={cat.id}
          type="button"
          onClick={() => onSelect(cat)}
          className={cn(
            "flex min-h-[64px] min-w-[56px] flex-col items-center justify-center gap-1 rounded-lg border p-2 text-center transition-colors",
            selected === cat.id
              ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-900/30 dark:text-blue-300"
              : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-gray-600",
          )}
        >
          {cat.icon && <span className="text-lg">{cat.icon}</span>}
          <span className="text-xs font-medium leading-tight">{cat.label}</span>
        </button>
      ))}
    </div>
  );
}
