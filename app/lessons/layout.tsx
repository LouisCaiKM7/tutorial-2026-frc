/** Lesson-index chrome per ARCHITECTURE.md §3. Currently just a width constraint; kept as
 * its own layout (rather than folded into the index page) so `/lessons/[lessonId]` can
 * layer its own layout on top without duplicating this one. */
export default function LessonsLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-[calc(100vh-3.5rem)]">{children}</div>;
}
