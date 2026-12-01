import Link from "next/link";
import { notFound } from "next/navigation";
import { Lesson } from "@/components/Lesson";
import { lessonById } from "@/lib/lesson-list";

export default async function LessonPage({ params, searchParams }: PageProps<"/lessons/[id]">) {
  const { id } = await params;
  const { s } = await searchParams;
  if (!lessonById(id)) notFound();
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <Link href="/lessons" className="link">
        ← Lessons
      </Link>
      <div className="mt-8">
        <Lesson id={id} initialSession={Number(s) || undefined} />
      </div>
    </main>
  );
}
