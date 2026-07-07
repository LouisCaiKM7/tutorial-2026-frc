import Link from "next/link";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

/** Top-level chrome, mounted once in app/layout.tsx per ARCHITECTURE.md §3. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="font-semibold text-slate-900 dark:text-slate-100">
          FRC WPILib Tutorial
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/" className="text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100">
            Home
          </Link>
          <Link href="/lessons" className="text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100">
            Lessons
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
