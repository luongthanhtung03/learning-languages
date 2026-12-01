"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, pct } from "@/lib/client";
import type { GroupStats, QuizDay, ToneScore } from "@/lib/db";
import { CREDIT, GROUPS } from "@/lib/drills";

export type Stats = { groups: GroupStats[]; quiz: { allTime: ToneScore[]; last100: ToneScore[]; days: QuizDay[] }; voiceHz: number | null };

export const sumScore = (rows: ToneScore[]) => {
  const total = rows.reduce((s, r) => s + r.total, 0);
  return total ? rows.reduce((s, r) => s + r.right, 0) / total : null;
};

export function Drills() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Stats>("/api/stats").then(setStats, (e: Error) => setError(e.message));
  }, []);

  const byGroup = new Map(stats?.groups.map((g) => [g.group_id, g]));
  const quiz = stats ? sumScore(stats.quiz.last100) : null;

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <h1 className="text-2xl font-medium tracking-tight">Tone trainer</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">
        Phase 0: sound only. Play the native line, record yours, compare the shapes. Rate yourself honestly; the app draws, it doesn&apos;t grade.
      </p>
      {error && <p className="mt-4 text-sm text-bad">{error}</p>}

      <ul className="enter-stagger mt-8 grid gap-3 sm:grid-cols-2">
        {GROUPS.map((g) => {
          const s = byGroup.get(g.id);
          return (
            <li key={g.id}>
              <Link href={`/practice/${g.id}`} className="card block p-5 transition hover:shadow-[0_0_0_1px_var(--accent)]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{g.title}</span>
                  <span className="text-xs text-muted">{g.items.length} drills</span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm text-muted">{g.note}</p>
                <p className="mt-3 text-xs text-muted">
                  {s ? `${s.attempts} recordings · ${s.rated ? `${pct(s.good / s.rated)} good` : "not rated yet"}` : "not started"}
                </p>
              </Link>
            </li>
          );
        })}
        <li>
          <Link href="/quiz" className="card block p-5 transition hover:shadow-[0_0_0_1px_var(--listen)]">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium">Ear quiz</span>
              <span className="text-xs text-muted">20 syllables</span>
            </div>
            <p className="mt-1.5 text-sm text-muted">Hear a random syllable, name its tone. Phase 0 target: 9 out of 10.</p>
            <p className="mt-3 text-xs text-muted">{quiz === null ? "not started" : `last 100 answers: ${pct(quiz)}`}</p>
          </Link>
        </li>
      </ul>

      {stats && stats.voiceHz === null && (
        <p className="mt-6 text-sm text-warn">
          Your normal voice isn&apos;t known yet: it is measured from your first 5 recordings. Start with &quot;The 4 tones&quot;.
        </p>
      )}
      <p className="mt-10 text-xs text-muted">{CREDIT}</p>
    </main>
  );
}
