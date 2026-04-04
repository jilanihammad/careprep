"use client";

import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { UserWithRole, UserRole } from "../types/admin.types";

export interface UserRowProps {
  user: UserWithRole;
  onRoleChange: (userId: string, role: UserRole) => void;
  onDelete?: (userId: string) => void;
  isUpdating?: boolean;
  isDeleting?: boolean;
}

const roles: { value: UserRole; label: string }[] = [
  { value: "NURSE", label: "Nurse" },
  { value: "CHARGE_NURSE", label: "Charge Nurse" },
  { value: "FACILITY_ADMIN", label: "Facility Admin" },
];

const roleBadgeVariant: Record<UserRole, "info" | "warning" | "success" | "error"> = {
  NURSE: "info",
  CHARGE_NURSE: "warning",
  FACILITY_ADMIN: "success",
  SUPER_ADMIN: "error",
};

export function UserRow({ user, onRoleChange, onDelete, isUpdating, isDeleting }: UserRowProps) {
  return (
    <tr className="border-b border-gray-200 dark:border-gray-700">
      <td className="px-4 py-3 text-sm text-gray-900 dark:text-gray-100">{user.name}</td>
      <td className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">{user.email}</td>
      <td className="px-4 py-3">
        <Badge variant={roleBadgeVariant[user.role]}>{user.role}</Badge>
      </td>
      <td className="px-4 py-3">
        <Select
          value={user.role}
          onValueChange={(val) => onRoleChange(user.id, val as UserRole)}
          disabled={isUpdating}
        >
          <SelectTrigger className="w-[160px]" aria-label={`Role for ${user.name}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {roles.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </td>
      <td className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">
        {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : "Never"}
      </td>
      <td className="px-4 py-3">
        {onDelete && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onDelete(user.id)}
            disabled={isDeleting}
            aria-label={`Delete ${user.name}`}
          >
            Delete
          </Button>
        )}
      </td>
    </tr>
  );
}
