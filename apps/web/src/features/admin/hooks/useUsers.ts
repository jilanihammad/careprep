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

export interface CreateUserPayload {
  name: string;
  email: string;
  role: UserRole;
  facilityId: string;
}

export function useCreateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ name, email, role, facilityId }: CreateUserPayload) =>
      apiClient<UserWithRole>(`/api/v1/facilities/${facilityId}/users`, {
        method: "POST",
        body: JSON.stringify({ name, email, role }),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["admin", "users", variables.facilityId],
      });
    },
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ userId, facilityId }: { userId: string; facilityId: string }) =>
      apiClient(`/api/v1/facilities/${facilityId}/users/${userId}`, {
        method: "DELETE",
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["admin", "users", variables.facilityId],
      });
    },
  });
}
