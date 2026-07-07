import * as React from "react";

export interface DiagramProps {
  /** Path under public/, e.g. "/diagrams/lesson1-periodic-loop.svg". */
  src: string;
  alt: string;
  caption?: string;
  className?: string;
}

/**
 * MDX content primitive per ARCHITECTURE.md §7 — static SVG/PNG in `public/diagrams/`, not
 * diagram-as-code. Plain `<img>` (not `next/image`) since diagram source dimensions vary
 * per-asset and aren't known ahead of authoring; the wrapper's job is just the caption and
 * consistent framing.
 */
export function Diagram({ src, alt, caption, className }: DiagramProps) {
  return (
    <figure className={className ? `my-6 ${className}` : "my-6"}>
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} loading="lazy" className="h-auto w-full" />
      </div>
      {caption ? (
        <figcaption className="mt-2 text-center text-sm text-slate-500 dark:text-slate-400">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}
