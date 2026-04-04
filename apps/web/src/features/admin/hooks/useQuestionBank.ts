import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { QuestionBankItem, PaginatedResponse } from "../types/admin.types";

interface QuestionBankParams {
  page: number;
  pageSize?: number;
  category?: string | null;
}

export function useQuestionBank({ page, pageSize = 20, category }: QuestionBankParams) {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (category) params.set("category", category);

  return useQuery<PaginatedResponse<QuestionBankItem>>({
    queryKey: ["admin", "questionBank", page, pageSize, category],
    queryFn: () =>
      apiClient<PaginatedResponse<QuestionBankItem>>(`/api/v1/question-bank?${params.toString()}`),
  });
}

export function useBulkQuestionAction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ ids, action }: { ids: string[]; action: "approve" | "reject" }) =>
      apiClient("/api/v1/question-bank/bulk-action", {
        method: "POST",
        body: JSON.stringify({ ids, action }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "questionBank"] });
    },
  });
}
