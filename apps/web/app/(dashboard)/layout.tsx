"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  CalendarDays,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  FileText,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  Stethoscope,
  TimerReset,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/providers/auth-provider";
import { DarkModeToggle } from "@/components/dark-mode-toggle";
import { ConnectionBanner } from "@/components/connection-banner";
import { IdleWarningModal } from "@/components/idle-warning-modal";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const clinicianNavItems: NavItem[] = [
  {
    href: "/patients",
    label: "Patients",
    description: "Roster and prep starts",
    icon: Users,
  },
  {
    href: "/priorities",
    label: "Priorities",
    description: "Needs action now",
    icon: TimerReset,
  },
  {
    href: "/checklists",
    label: "Checklists",
    description: "Active prep workflows",
    icon: ClipboardList,
  },
  {
    href: "/summaries",
    label: "Summaries",
    description: "SBAR handoff outputs",
    icon: FileText,
  },
];

const adminNavItems: NavItem[] = [
  {
    href: "/admin",
    label: "Admin",
    description: "Usage and governance",
    icon: Settings,
  },
];

const ADMIN_ROLES = new Set(["FACILITY_ADMIN", "SUPER_ADMIN"]);

const ROLE_LABELS: Record<string, string> = {
  NURSE: "Nurse",
  CHARGE_NURSE: "Charge Nurse",
  FACILITY_ADMIN: "Facility Admin",
  SUPER_ADMIN: "Super Admin",
};

const SECTION_COPY = [
  {
    match: "/patients",
    title: "Patient Command Center",
    subtitle: "Launch prep quickly, track active work, and keep the roster operational.",
  },
  {
    match: "/priorities",
    title: "Shift Priorities",
    subtitle: "See overdue follow-ups, blocked prep, and urgent resident work in one queue.",
  },
  {
    match: "/checklists",
    title: "Checklist Queue",
    subtitle: "Drive incomplete prep sessions toward handoff readiness with less friction.",
  },
  {
    match: "/summaries",
    title: "SBAR Library",
    subtitle: "Review finished prep summaries and move into provider handoff with confidence.",
  },
  {
    match: "/admin",
    title: "Operational Analytics",
    subtitle: "Monitor completion quality, blockers, and facility usage from one control plane.",
  },
];

function isRouteActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [todayLabel, setTodayLabel] = useState("Today");

  const isAdmin = user?.role ? ADMIN_ROLES.has(user.role) : false;
  const navItems = isAdmin ? [...clinicianNavItems, ...adminNavItems] : clinicianNavItems;
  const sectionCopy = useMemo(
    () => SECTION_COPY.find((entry) => pathname.startsWith(entry.match)) ?? SECTION_COPY[0]!,
    [pathname],
  );
  useEffect(() => {
    setTodayLabel(
      new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      }).format(new Date()),
    );
  }, []);

  return (
    <div className="app-shell-grid relative min-h-screen overflow-hidden bg-[hsl(var(--background))]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,hsl(var(--primary)/0.12),transparent_28%),radial-gradient(circle_at_top_right,hsl(var(--accent)/0.12),transparent_22%)]" />

      <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-[hsl(var(--border)/0.72)] bg-[hsl(var(--background)/0.84)] px-4 backdrop-blur-xl tablet:hidden">
        <button
          type="button"
          onClick={() => setSidebarOpen((open) => !open)}
          className="inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.78)] text-[hsl(var(--foreground))]"
          aria-label={sidebarOpen ? "Close menu" : "Open menu"}
        >
          {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>

        <Link href="/patients" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl clinical-gradient shadow-glow">
            <Stethoscope className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="font-heading text-lg font-semibold text-[hsl(var(--foreground))]">
              CarePrep
            </p>
            <p className="text-xs uppercase tracking-[0.2em] text-[hsl(var(--muted-foreground))]">
              Clinical workflow
            </p>
          </div>
        </Link>

        <DarkModeToggle />
      </header>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[hsl(var(--foreground)/0.32)] backdrop-blur-sm tablet:hidden"
          onClick={() => setSidebarOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setSidebarOpen(false)}
          role="button"
          tabIndex={-1}
          aria-label="Close sidebar"
        />
      )}

      <div className="relative z-10 flex min-h-screen tablet:flex-row">
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[hsl(var(--sidebar-border))] bg-[linear-gradient(180deg,hsl(var(--sidebar-bg)),hsl(220_41%_9%))] shadow-[28px_0_80px_-48px_hsl(220_40%_4%/.85)] transition-all duration-300",
            "tablet:sticky tablet:top-0 tablet:h-screen tablet:translate-x-0",
            collapsed ? "tablet:w-[6rem]" : "w-[18.75rem]",
            sidebarOpen ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <div
            className={cn(
              "border-b border-[hsl(var(--sidebar-border))] px-4 py-5",
              collapsed && "px-3",
            )}
          >
            <div className={cn("flex items-center gap-3", collapsed && "justify-center")}>
              <div className="flex h-12 w-12 items-center justify-center rounded-[1.25rem] clinical-gradient shadow-glow">
                <Stethoscope className="h-6 w-6 text-white" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="font-heading text-xl font-semibold text-white">CarePrep</p>
                  <p className="text-xs uppercase tracking-[0.26em] text-sidebar-text">
                    clinical command
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="px-4 py-4">
            <div
              className={cn(
                "rounded-[1.35rem] border border-white/8 bg-white/6 p-4 shadow-[inset_0_1px_0_hsl(0_0%_100%/.08)]",
                collapsed && "flex justify-center px-2",
              )}
            >
              {collapsed ? (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white">
                  <Activity className="h-5 w-5" />
                </div>
              ) : (
                <>
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.24em] text-sidebar-text">
                    Signed in as
                  </p>
                  <p className="mt-2 text-base font-semibold text-white">
                    {user?.role ? (ROLE_LABELS[user.role] ?? user.role) : "Clinician"}
                  </p>
                  <p className="mt-1 text-sm text-sidebar-text">
                    {user?.fname ?? "Facility"} operations workspace
                  </p>
                  <div className="mt-4 flex items-center gap-2">
                    <Badge variant="info" className="border-white/10 bg-white/8 text-white">
                      Protected
                    </Badge>
                    <span className="text-xs text-sidebar-text">{todayLabel}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main navigation">
            <div className="space-y-2">
              {navItems.map((item) => {
                const isActive = isRouteActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "group flex min-h-[3.5rem] items-center gap-3 rounded-[1.3rem] border px-3 py-3 transition-all duration-200",
                      collapsed && "justify-center px-0",
                      isActive
                        ? "border-white/15 bg-white/12 text-white shadow-[0_18px_35px_-26px_hsl(var(--sidebar-active)/0.9)]"
                        : "border-transparent text-sidebar-text hover:border-white/8 hover:bg-white/6 hover:text-white",
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-colors",
                        isActive ? "bg-[hsl(var(--sidebar-active)/0.18)]" : "bg-white/6",
                      )}
                    >
                      <item.icon className="h-5 w-5" />
                    </div>
                    {!collapsed && (
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{item.label}</p>
                        <p className="truncate text-xs text-inherit opacity-70">
                          {item.description}
                        </p>
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          </nav>

          <div className="border-t border-[hsl(var(--sidebar-border))] p-3">
            <div className="mb-3 hidden items-center justify-between tablet:flex">
              <DarkModeToggle className="border-white/10 bg-white/6 text-sidebar-text hover:text-white" />
              <button
                type="button"
                onClick={() => setCollapsed((value) => !value)}
                className="inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-full border border-white/10 bg-white/6 text-sidebar-text transition-all hover:text-white"
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {collapsed ? (
                  <ChevronsRight className="h-4 w-4" />
                ) : (
                  <ChevronsLeft className="h-4 w-4" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void logout()}
              title={collapsed ? "Sign out" : undefined}
              className={cn(
                "flex min-h-[3rem] w-full items-center gap-3 rounded-[1.1rem] border border-white/10 bg-white/6 px-3 py-2 text-sm font-semibold text-sidebar-text transition-all hover:border-white/16 hover:text-white",
                collapsed && "justify-center px-0",
              )}
            >
              <LogOut className="h-[1.125rem] w-[1.125rem] shrink-0" />
              {!collapsed && "Sign out"}
            </button>
          </div>
        </aside>

        <main className="relative flex-1 pb-28 tablet:pb-10">
          <ConnectionBanner />

          <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-5 tablet:px-6 tablet:py-8 desktop:px-8">
            <section className="hero-panel overflow-hidden rounded-[2rem] p-6 tablet:p-8">
              <div className="flex flex-col gap-6 desktop:flex-row desktop:items-end desktop:justify-between">
                <div className="max-w-3xl">
                  <span className="eyebrow">
                    <Sparkles className="h-3.5 w-3.5" />
                    Care coordination
                  </span>
                  <h1 className="mt-4 max-w-2xl text-4xl font-semibold text-balance text-[hsl(var(--foreground))] tablet:text-5xl">
                    {sectionCopy.title}
                  </h1>
                  <p className="mt-4 max-w-2xl text-base leading-7 text-[hsl(var(--muted-foreground))] tablet:text-lg">
                    {sectionCopy.subtitle}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 tablet:w-auto">
                  <div className="rounded-[1.5rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.84)] px-4 py-4 shadow-card">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
                      Workspace
                    </p>
                    <p className="mt-2 text-sm font-semibold text-[hsl(var(--foreground))]">
                      {user?.fid ?? "Facility"}
                    </p>
                  </div>
                  <div className="rounded-[1.5rem] border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.84)] px-4 py-4 shadow-card">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[hsl(var(--muted-foreground))]">
                      Today
                    </p>
                    <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-[hsl(var(--foreground))]">
                      <CalendarDays className="h-4 w-4 text-[hsl(var(--primary))]" />
                      {todayLabel}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <div>{children}</div>
          </div>
        </main>
      </div>

      <nav
        className="fixed bottom-4 left-4 right-4 z-40 rounded-[1.6rem] border border-[hsl(var(--border)/0.88)] bg-[hsl(var(--card)/0.9)] p-2 shadow-nav backdrop-blur-xl tablet:hidden"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-4 gap-2">
          {navItems.slice(0, 4).map((item) => {
            const isActive = isRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-[1.15rem] px-2 py-2 text-[0.7rem] font-semibold transition-all",
                  isActive
                    ? "bg-[linear-gradient(135deg,hsl(var(--primary)),hsl(var(--clinical)))] text-white shadow-glow"
                    : "text-[hsl(var(--muted-foreground))]",
                )}
              >
                <item.icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <IdleWarningModal />
    </div>
  );
}
