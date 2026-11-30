"use client";

import { api, pct } from "@/lib/client";
import type { Dashboard } from "@/lib/db";
import type { LevelProgress } from "@/lib/listening/level";

const GOAL = 30; // one deep episode a day for 30 days

export type ListeningDash = Dashboard & { ladder: LevelProgress };

/** A meter with a target mark. `lowerIsBetter` for the unknown-word share. */
function Meter({ value, target, label, lowerIsBetter, scale = 1 }: { value: number | null; target: number; label: string; lowerIsBetter?: boolean; scale?: number }) {
  const v = value ?? 0;
  const ok = value !== null && (lowerIsBetter ? v <= target : v >= target);
  const fmt = (x: number | null) => (x === null ? "—" : lowerIsBetter ? `${(x * 100).toFixed(1)}%` : pct(x));
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="text-muted">{label}</span>
        <span className={`tabular-nums ${ok ? "text-ok" : "text-muted"}`}>
          {fmt(value)} / {lowerIsBetter ? "≤ " : ""}{fmt(target)}
        </span>
      </div>
      <div className="relative mt-2 h-1 rounded-full bg-surface-2">
        <div className={`h-full rounded-full transition-[width] duration-700 ${ok ? "bg-ok" : "bg-listen"}`} style={{ width: `${Math.min(v / scale, 1) * 100}%` }} />
        <div className="absolute -top-1 h-3 w-px bg-foreground/50" style={{ left: `${(target / scale) * 100}%` }} />
      </div>
    </div>
  );
}

export function ListeningStats({ dash, onChange }: { dash: ListeningDash; onChange: (d: ListeningDash) => void }) {
  const { ladder } = dash;
  const move = async (level: number) => onChange(await api<ListeningDash>("/api/progress", { method: "POST", json: { level } }));
  const next = ladder.ladder.find((s) => s.level === ladder.level + 1);

  return (
    <section className="space-y-10">
      <div className="flex gap-10">
        <Stat value={`${Math.min(dash.doneToday, 1)}/1`} label="today" />
        <Stat value={dash.streak} label="day streak" />
        <Stat value={`${dash.totalDone}/${GOAL}`} label="episodes" />
      </div>

      <div className="grid gap-10 md:grid-cols-[1fr_300px]">
        <ol className="space-y-1">
          {ladder.ladder.map((s) => {
            const on = s.level === ladder.level;
            return (
              <li key={s.id} className={`flex items-start gap-4 rounded-xl px-3 py-2.5 ${on ? "bg-listen-soft" : ""}`}>
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs tabular-nums ${on ? "bg-listen text-background" : "bg-surface-2 text-muted"}`}>
                  {s.level}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={on ? "font-medium" : ""}>
                    {s.name} <span className="text-sm text-muted">· {s.cefr} · {s.accent}</span>
                  </p>
                  {on && <p className="text-sm text-muted">{s.style}{s.note ? ` ${s.note}` : ""}</p>}
                </div>
                {!on && (
                  <button className="link shrink-0" onClick={() => void move(s.level)}>
                    {s.level < ladder.level ? "easier day" : "try"}
                  </button>
                )}
              </li>
            );
          })}
        </ol>

        <div className="space-y-4">
          <p className="text-sm text-muted">Level {ladder.level} · last {ladder.window} of {ladder.rule.window} episodes</p>
          <Meter label="Understood on first listen" value={ladder.understood} target={ladder.rule.understood} />
          <Meter label="Unknown words" value={ladder.unknown} target={ladder.rule.unknown} lowerIsBetter scale={0.1} />
          {ladder.ready && next ? (
            <button className="btn-primary" onClick={() => void move(next.level)}>Move up to {next.name} →</button>
          ) : (
            <p className="text-sm text-muted">
              {ladder.window < ladder.rule.window
                ? `Move-up check after ${ladder.rule.window - ladder.window} more episode${ladder.rule.window - ladder.window === 1 ? "" : "s"} at this level.`
                : next
                  ? "Not yet: keep going until both meters reach their mark."
                  : "Top of the ladder. Keep it up."}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div>
      <p className="text-3xl font-light tabular-nums">{value}</p>
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}
