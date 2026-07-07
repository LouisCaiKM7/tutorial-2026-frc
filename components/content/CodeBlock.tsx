"use client";

import * as React from "react";
import { clsx } from "@/lib/clsx";

export type CodeBlockLanguage = "java" | "bash" | "shell" | "text" | "xml" | "properties";

export interface CodeBlockProps {
  language?: CodeBlockLanguage;
  /** Filename shown in the header, e.g. `DriveSubsystem.java`. */
  filename?: string;
  /** When true, lines starting with "+ " / "- " are highlighted as diff add/remove and the
   * prefix is stripped before rendering (used for Lesson 3's IO refactor before/after). */
  diff?: boolean;
  children: string;
  className?: string;
}

type DiffLineKind = "add" | "remove" | "context";

function classifyDiffLine(line: string): { kind: DiffLineKind; text: string } {
  if (line.startsWith("+ ")) return { kind: "add", text: line.slice(2) };
  if (line.startsWith("- ")) return { kind: "remove", text: line.slice(2) };
  return { kind: "context", text: line };
}

const diffLineClasses: Record<DiffLineKind, string> = {
  add: "bg-emerald-500/15 text-emerald-900 dark:text-emerald-200",
  remove: "bg-red-500/15 text-red-900 dark:text-red-200",
  context: "",
};

/**
 * MDX content primitive per ARCHITECTURE.md §7 — Java + shell code, a copy button, and
 * diff highlighting (for Lesson 3's IO refactor). Deliberately no token-level syntax
 * highlighter dependency yet (see final report) — the `language` prop is the seam a later
 * pass (e.g. Shiki/rehype-pretty-code) can hang off without changing call sites.
 */
export function CodeBlock({ language = "text", filename, diff = false, children, className }: CodeBlockProps) {
  const [copied, setCopied] = React.useState(false);
  const code = children.replace(/\n$/, "");

  const handleCopy = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API can be unavailable (insecure context, permissions) — fail silently,
      // the copy button just won't confirm; the code is still selectable/readable.
    }
  }, [code]);

  const lines = code.split("\n");

  return (
    <div className={clsx("my-4 overflow-hidden rounded-md border border-slate-200 dark:border-slate-800", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-100 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
        <span className="font-mono">{filename ?? language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="rounded px-2 py-0.5 font-medium hover:bg-slate-200 dark:hover:bg-slate-700"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto bg-slate-950 p-3 text-sm leading-relaxed text-slate-100">
        <code className="font-mono">
          {lines.map((line, i) => {
            if (!diff) {
              return (
                <div key={i}>
                  {line.length === 0 ? " " : line}
                </div>
              );
            }
            const { kind, text } = classifyDiffLine(line);
            return (
              <div key={i} className={clsx("px-1 -mx-1", diffLineClasses[kind])}>
                <span aria-hidden className="select-none opacity-60">
                  {kind === "add" ? "+ " : kind === "remove" ? "- " : "  "}
                </span>
                {text.length === 0 ? " " : text}
              </div>
            );
          })}
        </code>
      </pre>
    </div>
  );
}
