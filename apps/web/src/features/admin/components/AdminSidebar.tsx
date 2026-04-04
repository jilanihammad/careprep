"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Users, HelpCircle, CreditCard, Shield } from "lucide-react";
import { useAuth } from "@/providers/auth-provider";
import { cn } from "@/lib/utils";

interface SubNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** If set, only show for users with this role */
  requireRole?: string;
}

const subNavItems: SubNavItem[] = [
  { href: "/admin", label: "Analytics", icon: BarChart3 },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/questions", label: "Questions", icon: HelpCircle },
  { href: "/admin/billing", label: "Billing", icon: CreditCard },
  { href: "/super-admin", label: "Global Settings", icon: Shield, requireRole: "SUPER_ADMIN" },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const { user } = useAuth();

  return (
    <nav
      className="flex gap-1 overflow-x-auto border-b border-gray-200 pb-2 dark:border-gray-700 tablet:flex-col tablet:border-b-0 tablet:border-r tablet:pb-0 tablet:pr-4"
      aria-label="Admin navigation"
    >
      {subNavItems
        .filter((item) => !item.requireRole || item.requireRole === user?.role)
        .map((item) => {
          const isActive =
            item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-[2.75rem] items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                isActive
                  ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                  : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800",
              )}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
    </nav>
  );
}
