import Link from "next/link";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { getAllLessons } from "@/lib/lessons";

export default function LessonsIndexPage() {
  const lessons = getAllLessons();

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Lessons</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        Five live, mentor-led sessions. Each pairs lecture content with hands-on practice.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {lessons.map((lesson) => (
          <Link key={lesson.id} href={`/lessons/${lesson.id}`}>
            <Card className="h-full transition-shadow hover:shadow-md">
              <CardHeader>
                <Badge tone="info">Lesson {lesson.number}</Badge>
                <CardTitle className="mt-1">{lesson.title}</CardTitle>
                <CardDescription>{lesson.summary}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lesson.totalMinutes} min · {lesson.objectives.length} objectives ·{" "}
                  {lesson.exercises.length} exercises
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  );
}
