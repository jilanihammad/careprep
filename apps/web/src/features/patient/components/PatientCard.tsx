import { User, ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PatientCardProps } from "../types/patient.types";

export function PatientCard({
  firstName,
  lastName,
  room,
  mrn,
  activeSessionId,
  onContinuePrep,
}: PatientCardProps) {
  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="flex items-center gap-4 p-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/30">
          <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-gray-900 dark:text-gray-100">
            {lastName}, {firstName}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
            <span data-testid="patient-room">Room {room}</span>
            <span aria-hidden="true">|</span>
            <span data-testid="patient-mrn">MRN: {mrn}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {activeSessionId ? (
            <>
              <Badge variant="success">Active</Badge>
              <Button
                variant="primary"
                size="sm"
                onClick={() => onContinuePrep?.(activeSessionId)}
                className="min-h-[2.75rem] min-w-[2.75rem]"
              >
                Continue Prep
                <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </>
          ) : (
            <Badge variant="info">No session</Badge>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
