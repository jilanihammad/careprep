"use client";

import { useAuth } from "@/providers/auth-provider";
import { AdminSidebar } from "@/features/admin/components/AdminSidebar";
import { ErrorBoundary } from "@/components/error-boundary";
import { Spinner } from "@/components/ui/spinner";

const ADMIN_ROLES = new Set(["FACILITY_ADMIN", "SUPER_ADMIN"]);

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!user || !ADMIN_ROLES.has(user.role)) {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-4 p-6 text-center">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Access Denied</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          You need Facility Admin or higher permissions to access this area.
        </p>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="flex flex-col gap-6 tablet:flex-row">
        <AdminSidebar />
        <div className="flex-1">{children}</div>
      </div>
    </ErrorBoundary>
  );
}
