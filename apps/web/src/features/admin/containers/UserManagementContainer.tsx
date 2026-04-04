"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/providers/auth-provider";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUsers, useUpdateUserRole, useCreateUser, useDeleteUser } from "../hooks/useUsers";
import { UserRow } from "../components/UserRow";
import type { UserRole } from "../types/admin.types";

export function UserManagementContainer() {
  const { user } = useAuth();
  const { data: users, isLoading, isError, refetch } = useUsers(user?.fid);
  const updateRole = useUpdateUserRole();
  const createUser = useCreateUser();
  const deleteUser = useDeleteUser();

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("NURSE");

  function handleRoleChange(userId: string, role: UserRole) {
    if (!user?.fid) return;
    updateRole.mutate({ userId, role, facilityId: user.fid });
  }

  function handleDeleteUser(userId: string) {
    if (!user?.fid) return;
    deleteUser.mutate({ userId, facilityId: user.fid });
  }

  function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    if (!user?.fid || !newName.trim() || !newEmail.trim()) return;
    createUser.mutate(
      { name: newName.trim(), email: newEmail.trim(), role: newRole, facilityId: user.fid },
      {
        onSuccess: () => {
          setNewName("");
          setNewEmail("");
          setNewRole("NURSE");
          setShowCreateForm(false);
        },
      },
    );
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
      <div className="flex min-h-[300px] flex-col items-center justify-center gap-2">
        <p className="text-sm text-red-600 dark:text-red-400">
          Failed to load users. Please try again.
        </p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">User Management</h1>
        <Button variant="primary" size="sm" onClick={() => setShowCreateForm(!showCreateForm)}>
          {showCreateForm ? "Cancel" : "Add User"}
        </Button>
      </div>

      {/* Create user form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateUser}
          className="rounded-lg border border-gray-200 p-4 dark:border-gray-700"
        >
          <h2 className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
            Create New User
          </h2>
          <div className="grid grid-cols-1 gap-3 tablet:grid-cols-3">
            <Input
              label="Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
            <Input
              label="Email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
            />
            <div className="space-y-1.5">
              <label
                htmlFor="new-user-role"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Role
              </label>
              <select
                id="new-user-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="flex h-11 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-base dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
              >
                <option value="NURSE">Nurse</option>
                <option value="CHARGE_NURSE">Charge Nurse</option>
                <option value="FACILITY_ADMIN">Facility Admin</option>
              </select>
            </div>
          </div>
          <div className="mt-3">
            <Button type="submit" variant="primary" size="sm" disabled={createUser.isPending}>
              {createUser.isPending ? "Creating..." : "Create User"}
            </Button>
          </div>
        </form>
      )}

      {!users?.length ? (
        <div className="flex min-h-[200px] items-center justify-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">No users found.</p>
        </div>
      ) : (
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
                <th className="px-4 py-3 text-sm font-medium text-gray-500 dark:text-gray-400">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <UserRow
                  key={u.id}
                  user={u}
                  onRoleChange={handleRoleChange}
                  onDelete={handleDeleteUser}
                  isUpdating={updateRole.isPending}
                  isDeleting={deleteUser.isPending}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
