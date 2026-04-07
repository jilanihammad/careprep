"use client";

import Link from "next/link";
import { FileText } from "lucide-react";
import { useSessions } from "@/features/checklist/hooks/useSessions";
import { Spinner } from "@/components/ui/spinner";
import { Badge } from "@/components/ui/badge";

export default function SummariesPage() {
  const { data: sessions, isLoading } = useSessions({ status: "completed" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
          Completed Summaries
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Finished prep sessions with SBAR handoff summaries
        </p>
      </div>

      {isLoading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : !sessions || sessions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <FileText className="h-12 w-12 text-gray-300 dark:text-gray-600" />
          <p className="text-base font-medium text-gray-500 dark:text-gray-400">
            No completed summaries yet
          </p>
          <p className="text-sm text-gray-400 dark:text-gray-500">
            Summaries appear here after completing a prep checklist.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <Link
              key={session.id}
              href={`/sessions/${session.id}/summary`}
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
                  {session.summaryText && (
                    <p className="mt-1 line-clamp-2 text-xs text-gray-400 dark:text-gray-500">
                      {session.summaryText.slice(0, 150)}...
                    </p>
                  )}
                </div>
                <div className="ml-4 flex shrink-0 items-center gap-2">
                  <Badge variant="success">Completed</Badge>
                  {session.completedAt && (
                    <span className="text-xs text-gray-400 dark:text-gray-500">
                      {new Date(session.completedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
