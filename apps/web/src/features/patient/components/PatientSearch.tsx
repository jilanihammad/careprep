import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { PatientSearchProps } from "../types/patient.types";

export function PatientSearch({ value, onChange }: PatientSearchProps) {
  return (
    <div className="relative">
      <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--muted-foreground))]" />
      <Input
        type="search"
        placeholder="Search by patient, room, or MRN..."
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pl-11"
        aria-label="Search patients"
      />
    </div>
  );
}
