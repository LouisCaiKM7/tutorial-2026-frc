import type { MDXComponents } from "mdx/types";
import { Callout } from "@/components/content/Callout";
import { CodeBlock } from "@/components/content/CodeBlock";
import { Diagram } from "@/components/content/Diagram";

/**
 * Global MDX component mapping, required by `@next/mdx`'s App Router integration. Lesson
 * MDX files may still `import` these explicitly (as the placeholder content in
 * `content/lessons/*` does) — this mapping just makes them available un-imported too, and
 * gives plain Markdown elements (h2/h3/p/code/...) house styling consistent with the rest
 * of the app.
 */
export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    h2: (props) => (
      <h2 className="mt-8 mb-3 text-xl font-semibold text-slate-900 dark:text-slate-100" {...props} />
    ),
    h3: (props) => (
      <h3 className="mt-6 mb-2 text-lg font-semibold text-slate-900 dark:text-slate-100" {...props} />
    ),
    p: (props) => <p className="my-3 leading-relaxed text-slate-700 dark:text-slate-300" {...props} />,
    ul: (props) => <ul className="my-3 list-disc space-y-1 pl-6 text-slate-700 dark:text-slate-300" {...props} />,
    ol: (props) => <ol className="my-3 list-decimal space-y-1 pl-6 text-slate-700 dark:text-slate-300" {...props} />,
    a: (props) => <a className="text-blue-600 underline hover:no-underline dark:text-blue-400" {...props} />,
    code: (props) => (
      <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-sm dark:bg-slate-800" {...props} />
    ),
    Callout,
    CodeBlock,
    Diagram,
    ...components,
  };
}
