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
  Stethoscope,
} from "lucide-react";
import { useAuth } from "@/providers/auth-provider";
import { DarkModeToggle } from "@/components/dark-mode-toggle";
import { ConnectionBanner } from "@/components/connection-banner";
import { IdleWarningModal } from "@/components/idle-warning-modal";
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
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4 tablet:hidden">
        <button
          type="button"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-lg text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
          aria-label={sidebarOpen ? "Close menu" : "Open menu"}
        >
          {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <div className="flex items-center gap-2">
          <Stethoscope className="h-5 w-5 text-[hsl(var(--primary))]" />
          <span className="font-heading text-sm font-bold text-[hsl(var(--foreground))]">
            CarePrep
          </span>
        </div>
        <DarkModeToggle />
      </header>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px] tablet:hidden"
          onClick={() => setSidebarOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setSidebarOpen(false)}
          role="button"
          tabIndex={-1}
          aria-label="Close sidebar"
        />
      )}

      {/* Sidebar — dark theme for clinical authority */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex flex-col bg-sidebar-bg transition-all",
          "tablet:sticky tablet:top-0 tablet:z-auto tablet:h-screen tablet:translate-x-0",
          collapsed ? "tablet:w-[4.5rem]" : "w-[17rem]",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {/* Sidebar header */}
        <div className="flex h-14 items-center justify-between px-4">
          {!collapsed && (
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[hsl(var(--sidebar-active))]">
                <Stethoscope className="h-4 w-4 text-white" />
              </div>
              <span className="font-heading text-[0.9375rem] font-bold text-white">CarePrep</span>
            </div>
          )}
          {collapsed && (
            <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-[hsl(var(--sidebar-active))]">
              <Stethoscope className="h-4 w-4 text-white" />
            </div>
          )}
          <div className="flex items-center gap-1">
            <DarkModeToggle className="hidden text-sidebar-text tablet:inline-flex" />
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="hidden min-h-[2.25rem] min-w-[2.25rem] items-center justify-center rounded-lg text-sidebar-text hover:bg-white/10 tablet:inline-flex"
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
          <div className="mx-3 mb-2 rounded-lg bg-white/5 px-3 py-2.5">
            <p className="text-sm font-semibold text-white">
              {user?.role ? (ROLE_LABELS[user.role] ?? user.role) : "User"}
            </p>
            <p className="text-xs text-sidebar-text">{user?.fname ?? "Facility"}</p>
          </div>
        )}

        {/* Nav links */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pt-2" aria-label="Main navigation">
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex min-h-[2.75rem] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all",
                  collapsed && "justify-center px-0",
                  isActive
                    ? "bg-[hsl(var(--sidebar-active))] text-white shadow-sm"
                    : "text-sidebar-text hover:bg-white/8 hover:text-white",
                )}
              >
                <item.icon className="h-[1.125rem] w-[1.125rem] shrink-0" />
                {!collapsed && item.label}
              </Link>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="p-3">
          <button
            type="button"
            onClick={() => void logout()}
            title={collapsed ? "Sign out" : undefined}
            className={cn(
              "flex min-h-[2.75rem] w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-text transition-all hover:bg-white/8 hover:text-white",
              collapsed && "justify-center px-0",
            )}
          >
            <LogOut className="h-[1.125rem] w-[1.125rem] shrink-0" />
            {!collapsed && "Sign out"}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 pb-20 tablet:pb-0">
        <ConnectionBanner />
        <div className="mx-auto max-w-6xl p-4 tablet:p-6 desktop:p-8">{children}</div>
      </main>

      {/* Mobile bottom nav */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-nav tablet:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.slice(0, 4).map((item) => {
          const isActive = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-[3rem] min-w-[3rem] flex-col items-center justify-center gap-0.5 px-2 py-1 text-xs font-medium transition-colors",
                isActive
                  ? "text-[hsl(var(--primary))]"
                  : "text-[hsl(var(--muted-foreground))]",
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <IdleWarningModal />
    </div>
  );
}
