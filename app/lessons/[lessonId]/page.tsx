import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getAllLessons, getLessonMeta } from "@/lib/lessons";
import { LessonContentClient } from "./LessonContentClient";

export function generateStaticParams() {
  return getAllLessons().map((lesson) => ({ lessonId: lesson.id }));
}

export default async function LessonPage({
  params,
}: {
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  const meta = getLessonMeta(lessonId);
  if (!meta) notFound();

  return (
    <Suspense fallback={<p className="text-sm text-slate-400">Loading lesson…</p>}>
      <LessonContentClient meta={meta} />
    </Suspense>
  );
}
