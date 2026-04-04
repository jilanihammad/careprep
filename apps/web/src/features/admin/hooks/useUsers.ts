import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { UserWithRole, UserRole } from "../types/admin.types";

export function useUsers(facilityId: string | undefined) {
  return useQuery<UserWithRole[]>({
    queryKey: ["admin", "users", facilityId],
    queryFn: () => apiClient<UserWithRole[]>(`/api/v1/facilities/${facilityId}/users`),
    enabled: !!facilityId,
  });
}

export function useUpdateUserRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole; facilityId: string }) =>
      apiClient(`/api/v1/auth/users/${userId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["admin", "users", variables.facilityId],
      });
    },
  });
}
