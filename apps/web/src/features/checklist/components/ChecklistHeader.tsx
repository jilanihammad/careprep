import { AlertTriangle, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ChecklistHeaderProps } from "../types/checklist.types";

export function ChecklistHeader({
  complaint,
  patientName,
  room,
  mrn,
  hasEmergency,
}: ChecklistHeaderProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/30">
          <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">{patientName}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
            <span>Room {room}</span>
            <span aria-hidden="true">|</span>
            <span>MRN: {mrn}</span>
          </div>
        </div>
        {hasEmergency && (
          <Badge variant="error" className="flex items-center gap-1">
            <AlertTriangle className="h-3 w-3" />
            Emergency
          </Badge>
        )}
      </div>
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/50">
        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Chief Complaint</p>
        <p className="text-base font-semibold text-gray-900 dark:text-gray-100">{complaint}</p>
      </div>
    </div>
  );
}
