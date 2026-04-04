"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { useAdminStore } from "../stores/admin.store";
import { useQuestionBank, useBulkQuestionAction } from "../hooks/useQuestionBank";
import { QuestionBankRow } from "../components/QuestionBankRow";

const categories = ["All", "Medical History", "Medications", "Symptoms", "Social", "Insurance"];

export function QuestionBankEditorContainer() {
  const { questionPage, setQuestionPage, questionCategoryFilter, setQuestionCategoryFilter } =
    useAdminStore();
  const { data, isLoading, isError } = useQuestionBank({
    page: questionPage,
    category: questionCategoryFilter,
  });
  const bulkAction = useBulkQuestionAction();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  function handleBulkAction(action: "approve" | "reject") {
    if (selectedIds.size === 0) return;
    bulkAction.mutate(
      { ids: Array.from(selectedIds), action },
      { onSuccess: () => setSelectedIds(new Set()) },
    );
  }

  function handleSingleApprove(id: string) {
    bulkAction.mutate({ ids: [id], action: "approve" });
  }

  function handleSingleReject(id: string) {
    bulkAction.mutate({ ids: [id], action: "reject" });
  }

  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Question Bank</h1>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 tablet:flex-row tablet:items-center tablet:justify-between">
        <Select
          value={questionCategoryFilter ?? "All"}
          onValueChange={(val) => {
            setQuestionCategoryFilter(val === "All" ? null : val);
            setQuestionPage(1);
          }}
        >
          <SelectTrigger className="w-[200px]" aria-label="Filter by category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {categories.map((cat) => (
              <SelectItem key={cat} value={cat}>
                {cat}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {selectedIds.size > 0 && (
          <div className="flex gap-2">
            <span className="flex items-center text-sm text-gray-500 dark:text-gray-400">
              {selectedIds.size} selected
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleBulkAction("approve")}
              disabled={bulkAction.isPending}
            >
              Approve Selected
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => handleBulkAction("reject")}
              disabled={bulkAction.isPending}
            >
              Reject Selected
            </Button>
          </div>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : isError ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <p className="text-sm text-red-600 dark:text-red-400">
            Failed to load questions. Please try again.
          </p>
        </div>
      ) : !data?.data.length ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">No questions found.</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
            <table className="w-full text-left">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                    <span className="sr-only">Select</span>
                  </th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                    Question
                  </th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                    Category
                  </th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                    Status
                  </th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                    Source
                  </th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((q) => (
                  <QuestionBankRow
                    key={q.id}
                    question={q}
                    isSelected={selectedIds.has(q.id)}
                    onSelect={handleSelect}
                    onApprove={handleSingleApprove}
                    onReject={handleSingleReject}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuestionPage(questionPage - 1)}
                disabled={questionPage <= 1}
              >
                Previous
              </Button>
              <span className="text-sm text-gray-500 dark:text-gray-400">
                Page {questionPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setQuestionPage(questionPage + 1)}
                disabled={questionPage >= totalPages}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
