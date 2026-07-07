import { notFound } from "next/navigation";
import { LessonLayout } from "@/components/lesson/LessonLayout";
import { getLessonMeta } from "@/lib/lessons";

export default async function LessonIdLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  const meta = getLessonMeta(lessonId);
  if (!meta) notFound();

  return <LessonLayout meta={meta}>{children}</LessonLayout>;
}
