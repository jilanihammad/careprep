import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys, staleTimes } from "@/lib/query-keys";

export interface ComplaintCategory {
  id: string;
  label: string;
  icon?: string;
}

export function useComplaintCategories() {
  return useQuery({
    queryKey: [...queryKeys.checklists.all, "categories"],
    queryFn: () => apiClient<ComplaintCategory[]>("/api/v1/question-bank/categories"),
    staleTime: staleTimes.admin,
  });
}
