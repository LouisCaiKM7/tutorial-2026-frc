"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { clsx } from "@/lib/clsx";

const options: { value: "light" | "dark" | "system"; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

/** Manual light/dark/system override, per ARCHITECTURE.md §3 — a classroom projector may
 * need to force one mode regardless of OS setting, so this must be more than a system-
 * preference-only toggle. */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  // Avoid a hydration mismatch: the resolved theme isn't known on the server.
  React.useEffect(() => setMounted(true), []);

  return (
    <div
      role="group"
      aria-label="Theme"
      className="inline-flex rounded-md border border-slate-300 p-0.5 dark:border-slate-700"
    >
      {options.map((option) => {
        const active = mounted && theme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => setTheme(option.value)}
            className={clsx(
              "rounded px-2 py-1 text-xs font-medium transition-colors",
              active
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
