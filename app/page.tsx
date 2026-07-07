import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { getAllLessons } from "@/lib/lessons";

export default function HomePage() {
  const lessons = getAllLessons();

  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <p className="mb-2 text-sm font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        FIRST Robotics Competition
      </p>
      <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 sm:text-4xl">
        FRC WPILib Programming Tutorial
      </h1>
      <p className="mt-4 text-lg text-slate-600 dark:text-slate-300">
        A five-lesson course for teaching FRC robot programming with WPILib, built for
        live, mentor-led 2-3 hour classes: lecture content, hands-on practice in a real
        embedded WPILib dev environment, and an AI teaching assistant.
      </p>

      <div className="mt-8 flex gap-3">
        <Link href="/lessons">
          <Button size="lg">Browse the lessons</Button>
        </Link>
      </div>

      <ol className="mt-12 space-y-3">
        {lessons.map((lesson) => (
          <li key={lesson.id} className="flex items-baseline gap-3">
            <span className="font-mono text-sm text-slate-400 dark:text-slate-500">
              {String(lesson.number).padStart(2, "0")}
            </span>
            <Link
              href={`/lessons/${lesson.id}`}
              className="text-slate-800 hover:text-slate-950 hover:underline dark:text-slate-200 dark:hover:text-white"
            >
              {lesson.title}
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
