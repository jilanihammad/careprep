"use client";

import { useAuth } from "@/providers/auth-provider";
import { Spinner } from "@/components/ui/spinner";
import { useUsers, useUpdateUserRole } from "../hooks/useUsers";
import { UserRow } from "../components/UserRow";
import type { UserRole } from "../types/admin.types";

export function UserManagementContainer() {
  const { user } = useAuth();
  const { data: users, isLoading, isError } = useUsers(user?.fid);
  const updateRole = useUpdateUserRole();

  function handleRoleChange(userId: string, role: UserRole) {
    if (!user?.fid) return;
    updateRole.mutate({ userId, role, facilityId: user.fid });
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <p className="text-sm text-red-600 dark:text-red-400">
          Failed to load users. Please try again.
        </p>
      </div>
    );
  }

  if (!users?.length) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <p className="text-sm text-gray-500 dark:text-gray-400">No users found.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">User Management</h1>

      <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
        <table className="w-full text-left">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                Name
              </th>
              <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                Email
              </th>
              <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                Current Role
              </th>
              <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                Change Role
              </th>
              <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                Last Login
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <UserRow
                key={u.id}
                user={u}
                onRoleChange={handleRoleChange}
                isUpdating={updateRole.isPending}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
