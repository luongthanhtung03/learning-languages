"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { LessonSummary } from "@/lib/lesson-cycle";

const STATUS: Record<LessonSummary["status"], { label: string; cls: string }> = {
  passed: { label: "passed", cls: "text-ok" },
  current: { label: "current", cls: "text-accent" },
  later: { label: "", cls: "text-muted" },
};

/** With `onOpen`, rows are buttons (used inside the focus room); without it, links to /lessons/<id>. */
export function Lessons({ onOpen }: { onOpen?: (id: string) => void } = {}) {
  const [lessons, setLessons] = useState<LessonSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ lessons: LessonSummary[] }>("/api/lessons").then((r) => setLessons(r.lessons), (e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="text-sm text-bad">{error}</p>;
  if (!lessons) return <p className="text-sm text-muted">Loading…</p>;

  return (
    <div>
      <h1 className="text-2xl font-medium tracking-tight">Lessons</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">
        One session a day, about one lesson a week. Today shows the first session you haven&apos;t finished; after S6 comes the exit test, and only passing it moves you on. Placeholder titles until you have the book: edit{" "}
        <code className="kbd">content/lessons.json</code>.
      </p>
      <ul className="enter-stagger mt-6 space-y-2">
        {lessons.map((l) => {
          const cls = `card flex w-full items-center gap-4 px-5 py-3 text-left transition hover:shadow-[0_0_0_1px_var(--accent)] ${l.status === "later" ? "opacity-70" : ""}`;
          const row = (
            <>
              <span className="flex-1 font-medium">{l.title}</span>
              <span className="text-xs text-muted">
                {l.stepsDone}/{l.stepsTotal} steps
              </span>
              <span className={`w-16 text-right text-xs ${STATUS[l.status].cls}`}>{STATUS[l.status].label}</span>
            </>
          );
          return (
            <li key={l.id}>
              {onOpen ? (
                <button className={cls} onClick={() => onOpen(l.id)}>
                  {row}
                </button>
              ) : (
                <Link href={`/lessons/${l.id}`} className={cls}>
                  {row}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
