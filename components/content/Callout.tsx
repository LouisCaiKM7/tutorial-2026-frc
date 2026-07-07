import * as React from "react";
import { clsx } from "@/lib/clsx";

export type CalloutType = "info" | "warning" | "tip" | "exercise";

const config: Record<CalloutType, { label: string; icon: string; classes: string }> = {
  info: {
    label: "Info",
    icon: "i",
    classes:
      "border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200",
  },
  warning: {
    label: "Warning",
    icon: "!",
    classes:
      "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
  },
  tip: {
    label: "Tip",
    icon: "★",
    classes:
      "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200",
  },
  exercise: {
    label: "Exercise",
    icon: "✎",
    classes:
      "border-violet-300 bg-violet-50 text-violet-900 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-200",
  },
};

export interface CalloutProps {
  type?: CalloutType;
  title?: string;
  children: React.ReactNode;
}

/** MDX content primitive per ARCHITECTURE.md §7 — info/warning/tip/exercise asides. */
export function Callout({ type = "info", title, children }: CalloutProps) {
  const { label, icon, classes } = config[type];
  return (
    <div role="note" className={clsx("my-4 rounded-md border-l-4 p-4", classes)}>
      <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <span aria-hidden className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/10 text-xs dark:bg-white/10">
          {icon}
        </span>
        {title ?? label}
      </div>
      <div className="text-sm leading-relaxed [&>p]:m-0">{children}</div>
    </div>
  );
}
