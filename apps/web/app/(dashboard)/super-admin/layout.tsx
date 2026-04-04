"use client";

import { useAuth } from "@/providers/auth-provider";
import { Spinner } from "@/components/ui/spinner";
import { ErrorBoundary } from "@/components/error-boundary";

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!user || user.role !== "SUPER_ADMIN") {
    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center gap-4 p-6 text-center">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Access Denied</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          You need Super Admin permissions to access this area.
        </p>
      </div>
    );
  }

  return <ErrorBoundary>{children}</ErrorBoundary>;
}
