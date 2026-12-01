"use client";

import { useEffect, useState } from "react";
import { api, pct } from "@/lib/client";
import type { Attempt } from "@/lib/db";
import { GROUPS, drillById } from "@/lib/drills";
import { type Stats, sumScore } from "./Drills";
import { TimeChart } from "./StudyTime";
import { ToneChart } from "./ToneChart";
import type { StudyTime } from "@/lib/study-time";

const fmtDate = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

export function Progress() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [time, setTime] = useState<StudyTime | null>(null);

  useEffect(() => {
    api<Stats>("/api/stats").then(setStats, (e: Error) => setError(e.message));
    api<StudyTime>("/api/time").then(setTime, () => {});
    api<{ attempts: Attempt[] }>("/api/attempts?limit=20").then((r) => setAttempts(r.attempts), (e: Error) => setError(e.message));
  }, []);

  if (error) return <p className="text-sm text-bad">{error}</p>;
  if (!stats) return <p className="text-sm text-muted">Loading…</p>;

  const byGroup = new Map(stats.groups.map((g) => [g.group_id, g]));
  const tone = (rows: typeof stats.quiz.allTime, t: number) => rows.find((r) => r.tone === t);

  return (
    <div className="space-y-10">
      {time && (
        <section>
          <h1 className="text-xl font-medium tracking-tight">Study time</h1>
          <TimeChart data={time} />
        </section>
      )}
      <section>
        <h2 className="text-lg font-medium tracking-tight">Ear quiz</h2>
        {stats.quiz.allTime.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No answers yet.</p>
        ) : (
          <>
            <table className="mt-4 text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="pb-2 pr-8 font-normal" />
                  <th className="pb-2 pr-8 font-normal">last 100</th>
                  <th className="pb-2 font-normal">all time</th>
                </tr>
              </thead>
              <tbody>
                {[1, 2, 3, 4].map((t) => {
                  const recent = tone(stats.quiz.last100, t);
                  const all = tone(stats.quiz.allTime, t);
                  return (
                    <tr key={t}>
                      <td className="py-1 pr-8 text-muted">Tone {t}</td>
                      <td className="py-1 pr-8">{recent ? `${pct(recent.right / recent.total)} (${recent.total})` : "—"}</td>
                      <td className="py-1">{all ? `${pct(all.right / all.total)} (${all.total})` : "—"}</td>
                    </tr>
                  );
                })}
                <tr className="font-medium">
                  <td className="py-1 pr-8">All</td>
                  <td className="py-1 pr-8">{pct(sumScore(stats.quiz.last100))}</td>
                  <td className="py-1">{pct(sumScore(stats.quiz.allTime))}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">Phase 0 target: 90% in the last 100.</p>
            <div className="mt-5 flex h-24 items-end gap-1" aria-label="Score per day">
              {[...stats.quiz.days].reverse().map((d) => (
                <div key={d.day} className="flex w-6 flex-col items-center gap-1" title={`${d.day}: ${d.right}/${d.total}`}>
                  <div className={`w-full rounded-t ${d.right / d.total >= 0.9 ? "bg-ok" : "bg-listen"}`} style={{ height: `${Math.max(4, (d.right / d.total) * 80)}px` }} />
                  <span className="text-[10px] text-muted">{d.day.slice(8)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section>
        <h2 className="text-lg font-medium tracking-tight">Drills</h2>
        <p className="mt-1 text-xs text-muted">
          Your normal voice: {stats.voiceHz ? `${Math.round(stats.voiceHz)} Hz` : "not measured yet (needs 5 recordings)"}
        </p>
        <table className="mt-4 text-sm">
          <tbody>
            {GROUPS.map((g) => {
              const s = byGroup.get(g.id);
              return (
                <tr key={g.id}>
                  <td className="py-1 pr-8">{g.title}</td>
                  <td className="py-1 pr-8 text-muted">{s ? `${s.attempts} recordings` : "—"}</td>
                  <td className="py-1 pr-8 text-muted">{s?.rated ? `${pct(s.good / s.rated)} good` : ""}</td>
                  <td className="py-1 text-muted">{s?.last ? fmtDate(s.last) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section>
        <h2 className="text-lg font-medium tracking-tight">Recent recordings</h2>
        {attempts.length === 0 ? (
          <p className="mt-2 text-sm text-muted">None yet.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {attempts.map((a) => {
              const d = drillById(a.drill_id);
              return (
                <li key={a.id} className="card flex items-center gap-4 px-4 py-2">
                  <span className="w-16 text-xl">{d?.text ?? a.drill_id}</span>
                  {a.shape ? <ToneChart small lines={[{ kind: "you", shape: a.shape }]} /> : <span className="w-40 text-xs text-muted">no pitch</span>}
                  <audio controls preload="none" src={`/api/attempts/${a.id}/audio`} className="h-8 max-w-56" />
                  <span className={`text-xs ${a.rating === "good" ? "text-ok" : a.rating === "again" ? "text-bad" : "text-muted"}`}>{a.rating ?? "not rated"}</span>
                  <span className="ml-auto text-xs text-muted">{fmtDate(a.created_at)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
