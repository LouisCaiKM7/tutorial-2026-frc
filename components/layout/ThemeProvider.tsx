"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * Class-based dark mode via next-themes, with a manual override exposed through
 * `ThemeToggle` (ARCHITECTURE.md §3 — a classroom projector may need to force one mode
 * regardless of OS setting). `defaultTheme="system"` still respects OS preference until a
 * mentor explicitly overrides it.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem>
      {children}
    </NextThemesProvider>
  );
}
