"use client";

import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { useSessions } from "@/features/checklist/hooks/useSessions";
import { Spinner } from "@/components/ui/spinner";
import { Badge } from "@/components/ui/badge";

export default function ChecklistsPage() {
  const { data: sessions, isLoading } = useSessions({ status: "active" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Active Checklists</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          In-progress and ready-for-review prep sessions
        </p>
      </div>

      {isLoading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : !sessions || sessions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <ClipboardList className="h-12 w-12 text-gray-300 dark:text-gray-600" />
          <p className="text-base font-medium text-gray-500 dark:text-gray-400">
            No active checklists
          </p>
          <p className="text-sm text-gray-400 dark:text-gray-500">
            Start a prep from the{" "}
            <Link href="/patients" className="text-blue-600 hover:underline dark:text-blue-400">
              patient list
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <Link
              key={session.id}
              href={`/patients/${session.patientId}`}
              className="block rounded-lg border border-gray-200 p-4 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800"
            >
              <div className="flex items-center justify-between">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-gray-900 dark:text-gray-100">
                    {session.patientName ?? "Unknown Patient"}
                  </p>
                  <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                    {session.chiefComplaintText}
                  </p>
                  {session.patientRoom && (
                    <p className="mt-0.5 text-xs text-gray-400 dark:text-gray-500">
                      Room {session.patientRoom} | {session.patientMrn}
                    </p>
                  )}
                </div>
                <div className="ml-4 flex shrink-0 items-center gap-2">
                  <Badge variant={session.status === "READY" ? "success" : "info"}>
                    {session.status === "READY" ? "Ready" : "In Progress"}
                  </Badge>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
