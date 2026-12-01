"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { Block, PlanItem, TodayPlan } from "@/lib/plan";
import { EXIT_SESSION, PHASE0_DAYS } from "@/lib/plan";
import type { StudyTime } from "@/lib/study-time";
import { TodayTime } from "./StudyTime";

const BLOCK_NOTE: Record<Block, string> = {
  A: "Block A · core",
  B: "Block B · ear time and review (do it at another time of day)",
};

const fmtDay = (day: string, opts: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, opts);

function headline(p: TodayPlan) {
  if (p.status === "unset" || !p.startDate) return { title: "When do you start?", sub: "Pick your first study day. Phase 0 (2 weeks of sound) begins that day." };
  if (p.status === "before") return { title: "Not started yet", sub: `Phase 0 starts ${fmtDay(p.startDate, { weekday: "long", day: "numeric", month: "long" })}.` };
  if (p.status === "off") return { title: "Sunday: rest", sub: "Nothing planned. Sleep is part of the plan: sounds settle overnight." };
  if (p.status === "phase0") return { title: "Today", sub: `Phase 0 · sound only · day ${p.phase0Day} of ${PHASE0_DAYS}` };
  if (!p.lesson) return { title: "Today", sub: "Phase 1 · all lessons passed" };
  return { title: "Today", sub: `Phase 1 · ${p.lesson.title} · ${p.lesson.session === EXIT_SESSION ? "exit test" : `S${p.lesson.session}`}` };
}

export function Today() {
  const router = useRouter();
  const [plan, setPlan] = useState<TodayPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editStart, setEditStart] = useState(false);
  const [time, setTime] = useState<StudyTime | null>(null);

  useEffect(() => {
    api<TodayPlan>("/api/plan").then(setPlan, (e: Error) => setError(e.message));
    api<StudyTime>("/api/time").then(setTime, () => {});
  }, []);

  const change = async (json: Record<string, unknown>) => {
    try {
      setPlan(await api<TodayPlan>("/api/plan", { method: "POST", json }));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const startFocus = async () => {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      // the focus room shows its own "enter fullscreen" gate
    }
    router.push("/focus");
  };

  if (!plan) return <main className="mx-auto w-full max-w-4xl px-6 py-12">{error ? <p className="text-bad">{error}</p> : null}</main>;

  const h = headline(plan);
  const left = plan.items.reduce((n, i) => n + (i.done ? 0 : i.minutes), 0);
  const allDone = plan.items.length > 0 && left === 0 && plan.items.every((i) => i.done);
  const blocks = (["A", "B"] as const).map((b) => ({ block: b, items: plan.items.filter((i) => i.block === b) })).filter((b) => b.items.length);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-6 py-12 md:pt-16">
      <div className="enter-stagger space-y-8">
        <header>
          <p className="text-sm text-muted">
            {fmtDay(plan.date, { weekday: "long", day: "numeric", month: "long" })}
            {left > 0 && ` · about ${left} min left`}
          </p>
          <h1 className="mt-2 text-5xl font-semibold tracking-tight">{allDone ? "Done for today." : h.title}</h1>
          <p className="mt-2 text-muted">{h.sub}</p>
          {time && <TodayTime data={time} />}
        </header>

        {error && <p className="text-sm text-bad">{error}</p>}

        {!plan.startDate && <StartPicker onSave={(date) => change({ action: "start", date })} />}

        {blocks.map(({ block, items }) => (
          <section key={block}>
            <h2 className="text-xs font-medium uppercase tracking-wider text-muted">{BLOCK_NOTE[block]}</h2>
            <ul className="mt-2 space-y-1">
              {items.map((i) => (
                <Item key={i.key} item={i} onToggle={() => change({ action: "done", key: i.key, done: !i.done, day: plan.date })} />
              ))}
            </ul>
          </section>
        ))}

        {plan.items.length > 0 && !allDone && (
          <button className="btn-primary px-8 py-3 text-base" onClick={startFocus}>
            Begin
          </button>
        )}

        <footer className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-6 text-sm">
          {(plan.status === "phase0" || plan.status === "phase1") && (
            <label className="flex cursor-pointer items-center gap-2 text-muted">
              <input type="checkbox" checked={plan.tired} onChange={(e) => change({ action: "tired", tired: e.target.checked })} className="accent-[var(--accent)]" />
              Tired today: Block A only, plus 10 min out loud
            </label>
          )}
          {plan.startDate && (
          <span className="ml-auto text-muted">
            Start:{" "}
            {editStart ? (
              // saved on Enter or when you click away, never while typing (a half-typed year is a valid-looking date)
              <input
                type="date"
                defaultValue={plan.startDate ?? undefined}
                autoFocus
                className="input inline w-auto py-0"
                onBlur={(e) => {
                  setEditStart(false);
                  if (e.target.value && e.target.value !== plan.startDate) void change({ action: "start", date: e.target.value });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") setEditStart(false);
                }}
              />
            ) : (
              <button className="link" onClick={() => setEditStart(true)} title="Change your Phase 0 start date">
                {fmtDay(plan.startDate, { day: "numeric", month: "short", year: "numeric" })}
              </button>
            )}
          </span>
          )}
        </footer>
      </div>
    </main>
  );
}

/** First run: no start date yet. Nothing is saved until you press Save. */
function StartPicker({ onSave }: { onSave: (date: string) => void }) {
  const [date, setDate] = useState("");
  const monday = date ? new Date(`${date}T00:00:00`).getDay() === 1 : true;
  return (
    <section className="card max-w-md p-6">
      <label className="text-sm text-muted" htmlFor="start-date">
        First study day
      </label>
      <div className="mt-2 flex items-center gap-3">
        <input id="start-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input w-auto" />
        <button className="btn-primary" disabled={!date} onClick={() => onSave(date)}>
          Save
        </button>
      </div>
      <p className="mt-3 text-xs text-muted">
        {monday ? "A Monday is easiest: Sunday is the rest day." : "Not a Monday: fine, but your first week will be shorter."} You can change it later.
      </p>
    </section>
  );
}

function Item({ item, onToggle }: { item: PlanItem; onToggle: () => void }) {
  const body = (
    <span className="min-w-0 flex-1">
      <span className={`block text-lg leading-snug transition ${item.done ? "text-muted line-through decoration-muted/50" : ""}`}>{item.title}</span>
      <span className="block text-sm text-muted">{item.detail}</span>
    </span>
  );
  return (
    <li className="-mx-4 flex items-center gap-4 rounded-xl px-4 py-3 transition hover:bg-surface">
      <button
        onClick={onToggle}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${item.done ? "border-ok bg-ok text-background" : "border-line hover:border-accent"}`}
        aria-label={item.done ? `Mark “${item.title}” not done` : `Mark “${item.title}” done`}
      >
        {item.done && <span className="pop text-xs">✓</span>}
      </button>
      {item.href ? (
        <Link href={item.href} className="flex min-w-0 flex-1 items-center gap-4">
          {body}
        </Link>
      ) : (
        body
      )}
      <span className="shrink-0 text-sm tabular-nums text-muted">
        {item.minutes ? `${item.minutes} min` : ""}
        {!item.href && <span className="ml-2 text-xs">· outside the app</span>}
      </span>
    </li>
  );
}
