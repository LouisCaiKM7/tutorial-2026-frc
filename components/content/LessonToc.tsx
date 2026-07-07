"use client";

import * as React from "react";
import { clsx } from "@/lib/clsx";

export interface LessonTocProps {
  /** id of the container element wrapping the rendered MDX (e.g. the <article>). */
  containerId: string;
  className?: string;
}

interface TocEntry {
  id: string;
  text: string;
  level: 2 | 3;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-");
}

/**
 * MDX content primitive per ARCHITECTURE.md §7 — a table of contents derived from MDX
 * headings. Rather than requiring a remark/rehype plugin in the build pipeline, this scans
 * the rendered `h2`/`h3` elements inside `containerId` on mount (assigning slug ids where
 * missing) and highlights the section currently in view via IntersectionObserver — real,
 * working in-page navigation for lecture-mode content per ARCHITECTURE.md §3 ("in-page
 * navigation uses anchors/TOC derived from MDX headings, not further routing").
 */
export function LessonToc({ containerId, className }: LessonTocProps) {
  const [entries, setEntries] = React.useState<TocEntry[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container) return;

    const headings = Array.from(container.querySelectorAll<HTMLElement>("h2, h3"));
    const seen = new Set<string>();
    const next: TocEntry[] = headings.map((heading) => {
      if (!heading.id) {
        const base = slugify(heading.textContent ?? "");
        let candidate = base;
        let n = 1;
        while (seen.has(candidate) || document.getElementById(candidate)) {
          candidate = `${base}-${n++}`;
        }
        heading.id = candidate;
      }
      seen.add(heading.id);
      return {
        id: heading.id,
        text: heading.textContent ?? "",
        level: heading.tagName === "H3" ? 3 : 2,
      };
    });
    setEntries(next);

    const observer = new IntersectionObserver(
      (observedEntries) => {
        const visible = observedEntries.find((e) => e.isIntersecting);
        if (visible) {
          setActiveId(visible.target.id);
        }
      },
      { rootMargin: "0px 0px -70% 0px", threshold: 0 },
    );
    headings.forEach((h) => observer.observe(h));
    return () => observer.disconnect();
  }, [containerId]);

  if (entries.length === 0) return null;

  return (
    <nav aria-label="On this page" className={clsx("text-sm", className)}>
      <div className="mb-2 font-semibold text-slate-900 dark:text-slate-100">On this page</div>
      <ul className="space-y-1 border-l border-slate-200 dark:border-slate-800">
        {entries.map((entry) => (
          <li key={entry.id} style={{ paddingLeft: entry.level === 3 ? "1.5rem" : "0.75rem" }}>
            <a
              href={`#${entry.id}`}
              className={clsx(
                "-ml-px block border-l-2 py-0.5 pl-3 transition-colors",
                activeId === entry.id
                  ? "border-slate-900 font-medium text-slate-900 dark:border-slate-100 dark:text-slate-100"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
              )}
            >
              {entry.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
