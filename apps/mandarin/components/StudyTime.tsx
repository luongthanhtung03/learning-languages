"use client";

import type { StudyTime as Data } from "@/lib/study-time";

const mins = (s: number) => Math.round(s / 60);
const hm = (s: number) => {
  const m = mins(s);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}` : `${m} min`;
};

/** One line + bar for Today: minutes studied against the 2h30 goal. */
export function TodayTime({ data }: { data: Data }) {
  const pct = Math.min(1, data.today / data.goal);
  return (
    <div className="mt-4 max-w-sm">
      <p className="text-sm text-muted">
        <span className="text-foreground">{hm(data.today)}</span> of {hm(data.goal)} studied today · {hm(data.week)} this week
      </p>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2">
        <div className={`h-full transition-[width] duration-500 ${pct >= 1 ? "bg-ok" : "bg-accent"}`} style={{ width: `${pct * 100}%` }} />
      </div>
    </div>
  );
}

/** Last 14 days as bars, with the daily goal as a line. */
export function TimeChart({ data }: { data: Data }) {
  const top = Math.max(data.goal * 1.2, ...data.days.map((d) => d.seconds));
  const H = 96;
  return (
    <div>
      <div className="relative mt-4 flex items-end gap-1.5" style={{ height: H }} aria-label="Minutes studied per day">
        <div className="absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: (data.goal / top) * H }} title="2h30 goal" />
        {data.days.map((d) => {
          const sunday = new Date(`${d.day}T00:00:00`).getDay() === 0;
          return (
            <div key={d.day} className="relative flex w-7 flex-col items-center justify-end" style={{ height: H }} title={`${d.day}: ${hm(d.seconds)}`}>
              <div
                className={`w-full rounded-t ${d.seconds >= data.goal ? "bg-ok" : sunday ? "bg-line" : "bg-accent"}`}
                style={{ height: d.seconds ? Math.max(3, (d.seconds / top) * H) : 0 }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5">
        {data.days.map((d) => (
          <span key={d.day} className="w-7 text-center text-[10px] text-muted">
            {d.day.slice(8)}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">
        Average on study days since your start (Mon–Sat, not today): {data.studyDayAverage === null ? "—" : hm(data.studyDayAverage)} · goal {hm(data.goal)} · dashed line = goal
      </p>
    </div>
  );
}
