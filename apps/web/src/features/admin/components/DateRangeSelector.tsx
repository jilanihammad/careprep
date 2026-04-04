"use client";

import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import type { DateRange } from "../types/admin.types";

export interface DateRangeSelectorProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(0, 0, 0, 0);
  return d;
}

const presets: { key: string; label: string; days: number }[] = [
  { key: "7d", label: "Last 7 days", days: 7 },
  { key: "14d", label: "Last 14 days", days: 14 },
  { key: "30d", label: "Last 30 days", days: 30 },
  { key: "90d", label: "Last 90 days", days: 90 },
];

export function DateRangeSelector({ value, onChange }: DateRangeSelectorProps) {
  const currentKey = presets.find((p) => p.label === value.label)?.key ?? "7d";

  function handleChange(key: string) {
    const preset = presets.find((p) => p.key === key);
    if (!preset) return;
    onChange({
      from: daysAgo(preset.days),
      to: new Date(),
      label: preset.label,
    });
  }

  return (
    <Select value={currentKey} onValueChange={handleChange}>
      <SelectTrigger className="w-[180px]" aria-label="Date range">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {presets.map((p) => (
          <SelectItem key={p.key} value={p.key}>
            {p.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
