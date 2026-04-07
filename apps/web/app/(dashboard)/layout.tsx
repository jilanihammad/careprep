"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Users,
  ClipboardList,
  FileText,
  Settings,
  Menu,
  X,
  LogOut,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { useAuth } from "@/providers/auth-provider";
import { DarkModeToggle } from "@/components/dark-mode-toggle";
import { ConnectionBanner } from "@/components/connection-banner";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const clinicianNavItems: NavItem[] = [
  { href: "/patients", label: "Patients", icon: Users },
  { href: "/checklists", label: "Checklists", icon: ClipboardList },
  { href: "/summaries", label: "Summaries", icon: FileText },
];

const adminNavItems: NavItem[] = [
  { href: "/admin", label: "Admin", icon: Settings },
];

const ADMIN_ROLES = new Set(["FACILITY_ADMIN", "SUPER_ADMIN"]);

const ROLE_LABELS: Record<string, string> = {
  NURSE: "Nurse",
  CHARGE_NURSE: "Charge Nurse",
  FACILITY_ADMIN: "Facility Admin",
  SUPER_ADMIN: "Super Admin",
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const isAdmin = user?.role ? ADMIN_ROLES.has(user.role) : false;
  const navItems = isAdmin ? [...clinicianNavItems, ...adminNavItems] : clinicianNavItems;

  return (
    <div className="flex min-h-screen flex-col bg-[hsl(var(--background))] tablet:flex-row">
      {/* Mobile header */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-700 dark:bg-gray-900 tablet:hidden">
        <button
          type="button"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-md hover:bg-gray-100 dark:hover:bg-gray-800"
          aria-label={sidebarOpen ? "Close menu" : "Open menu"}
        >
          {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">CarePrep</span>
        <DarkModeToggle />
      </header>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 tablet:hidden"
          onClick={() => setSidebarOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setSidebarOpen(false)}
          role="button"
          tabIndex={-1}
          aria-label="Close sidebar"
        />
      )}

      {/* Sidebar (tablet+) / slide-over (mobile) */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex flex-col border-r border-gray-200 bg-white transition-all dark:border-gray-700 dark:bg-gray-900",
          "tablet:sticky tablet:top-0 tablet:z-auto tablet:h-screen tablet:translate-x-0",
          collapsed ? "tablet:w-16" : "w-64",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* Sidebar header */}
        <div className="flex h-14 items-center justify-between border-b border-gray-200 px-4 dark:border-gray-700">
          {!collapsed && (
            <span className="text-lg font-bold text-gray-900 dark:text-gray-100">CarePrep</span>
          )}
          <div className="flex items-center gap-1">
            <DarkModeToggle className="hidden tablet:inline-flex" />
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="hidden min-h-[2.25rem] min-w-[2.25rem] items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800 tablet:inline-flex"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <ChevronsRight className="h-4 w-4" />
              ) : (
                <ChevronsLeft className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* User info */}
        {!collapsed && (
          <div className="border-b border-gray-200 px-4 py-3 dark:border-gray-700">
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
              {user?.role ? (ROLE_LABELS[user.role] ?? user.role) : "User"}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">Sunrise Senior Living</p>
          </div>
        )}

        {/* Nav links */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-2" aria-label="Main navigation">
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex min-h-[2.75rem] items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  collapsed && "justify-center px-0",
                  isActive
                    ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                    : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800",
                )}
              >
                <item.icon className="h-5 w-5 shrink-0" />
                {!collapsed && item.label}
              </Link>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="border-t border-gray-200 p-2 dark:border-gray-700">
          <button
            type="button"
            onClick={() => void logout()}
            title={collapsed ? "Sign out" : undefined}
            className={cn(
              "flex min-h-[2.75rem] w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800",
              collapsed && "justify-center px-0",
            )}
          >
            <LogOut className="h-5 w-5 shrink-0" />
            {!collapsed && "Sign out"}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 pb-20 tablet:pb-0">
        <ConnectionBanner />
        <div className="mx-auto max-w-7xl p-4 tablet:p-6 desktop:p-8">{children}</div>
      </main>

      {/* Mobile bottom nav */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900 tablet:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.slice(0, 4).map((item) => {
          const isActive = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-[3rem] min-w-[3rem] flex-col items-center justify-center gap-0.5 px-2 py-1 text-xs",
                isActive ? "text-blue-600 dark:text-blue-400" : "text-gray-500 dark:text-gray-400",
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
