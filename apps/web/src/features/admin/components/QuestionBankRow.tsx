"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { QuestionBankItem } from "../types/admin.types";

export interface QuestionBankRowProps {
  question: QuestionBankItem;
  isSelected: boolean;
  onSelect: (id: string, checked: boolean) => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}

const statusVariant: Record<string, "info" | "success" | "warning" | "error"> = {
  approved: "success",
  pending: "warning",
  rejected: "error",
};

export function QuestionBankRow({
  question,
  isSelected,
  onSelect,
  onApprove,
  onReject,
}: QuestionBankRowProps) {
  return (
    <tr className="border-b border-gray-200 dark:border-gray-700">
      <td className="px-4 py-3">
        <Checkbox
          checked={isSelected}
          onCheckedChange={(checked) => onSelect(question.id, checked === true)}
          aria-label={`Select question: ${question.text}`}
        />
      </td>
      <td className="max-w-md px-4 py-3 text-sm text-gray-900 dark:text-gray-100">
        {question.text}
      </td>
      <td className="px-4 py-3">
        <Badge variant="info">{question.category}</Badge>
      </td>
      <td className="px-4 py-3">
        <Badge variant={statusVariant[question.status] ?? "info"}>{question.status}</Badge>
      </td>
      <td className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">
        {question.source === "llm_suggested" ? "AI Suggested" : "Manual"}
      </td>
      <td className="px-4 py-3">
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onApprove(question.id)}
            disabled={question.status === "approved"}
            aria-label={`Approve question: ${question.text}`}
          >
            Approve
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onReject(question.id)}
            disabled={question.status === "rejected"}
            aria-label={`Reject question: ${question.text}`}
          >
            Reject
          </Button>
        </div>
      </td>
    </tr>
  );
}
