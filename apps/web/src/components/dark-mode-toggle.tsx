"use client";

import { Sun, Moon, Monitor } from "lucide-react";
import { useTheme } from "@/providers/theme-provider";
import { cn } from "@/lib/utils";

/**
 * Dark mode toggle: cycles light -> dark -> auto.
 * Auto-dark 19:00-06:00 by default (nurses work night shifts).
 * Persists preference via localStorage key (NOT PHI).
 */
export function DarkModeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  function cycle() {
    const order = ["light", "dark", "auto"] as const;
    const current = order.indexOf(theme);
    const next = order[(current + 1) % order.length]!;
    setTheme(next);
  }

  const label =
    theme === "light"
      ? "Switch to dark mode"
      : theme === "dark"
        ? "Switch to auto mode"
        : "Switch to light mode";

  return (
    <button
      type="button"
      onClick={cycle}
      className={cn(
        "inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-md transition-colors",
        "hover:bg-gray-100 dark:hover:bg-gray-800",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
        className,
      )}
      aria-label={label}
      title={label}
    >
      {theme === "light" && <Sun className="h-5 w-5" />}
      {theme === "dark" && <Moon className="h-5 w-5" />}
      {theme === "auto" && <Monitor className="h-5 w-5" />}
    </button>
  );
}
