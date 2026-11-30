"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { DAY_LABEL, itemKey, type PlanItem, type TodayPlan } from "@/lib/plan-types";
import type { StudyTime } from "@/lib/study-time";
import { itemMinutes, itemSkill, SKILL_STYLE, SkillIcon } from "./skill";
import { TimeSummary } from "./StudyTime";

export function itemHref(i: PlanItem) {
  if (i.kind === "listening") return `/listening/${i.episodeId}`;
  if (i.kind === "speaking") return `/speaking/practice/${i.topicNo}?kind=${i.sessionKind}`;
  if (i.kind === "review") return `/review?session=${i.session}`;
  return `/speaking/transcribe/${i.recordingId}`;
}

export function itemLabel(i: PlanItem) {
  if (i.kind === "listening") return "Listen";
  if (i.kind === "review") return i.session === 2 ? "Review 2" : "Review";
  if (i.kind === "speaking") return i.sessionKind === "new" ? "Speak" : i.sessionKind === "revisit" ? "Revisit" : "Self-check";
  return "Transcribe";
}

export function Today() {
  const router = useRouter();
  const [plan, setPlan] = useState<TodayPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [time, setTime] = useState<StudyTime | null>(null);

  useEffect(() => {
    api<TodayPlan>("/api/plan").then(setPlan, (e: Error) => setError(e.message));
    api<StudyTime>("/api/time").then(setTime, () => {});
  }, []);

  const startFocus = async () => {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      // the focus room shows its own "enter fullscreen" gate
    }
    router.push("/focus");
  };

  const skip = async (i: PlanItem) => setPlan(await api<TodayPlan>("/api/plan", { method: "POST", json: { action: "skip", key: itemKey(i) } }));

  const more = async () => setPlan(await api<TodayPlan>("/api/plan", { method: "POST", json: { action: "more" } }));
  const moreTopic = async () => setPlan(await api<TodayPlan>("/api/plan", { method: "POST", json: { action: "topic" } }));

  const allDone = !!plan?.items.length && plan.items.every((i) => i.done);
  const minutesLeft = plan?.items.reduce((n, i) => n + (i.done ? 0 : itemMinutes(i)), 0) ?? 0;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-6 py-12 md:pt-20">
      {error && <p className="text-bad">{error}</p>}
      {plan && (
        <div className="enter-stagger space-y-10">
          <header>
            <p className="text-sm text-muted">
              {new Date(`${plan.date}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
              {plan.dayType !== "new" && ` · ${DAY_LABEL[plan.dayType]}`}
              {minutesLeft > 0 && ` · about ${minutesLeft} min left`}
            </p>
            <h1 className="mt-2 text-5xl font-semibold tracking-tight">{allDone ? "Done for today." : "Today"}</h1>
            {time && <TimeSummary data={time} />}
          </header>

          <ul className="space-y-2">
            {plan.items.map((i) => (
              <li key={itemKey(i)} className="group relative">
                <Link href={itemHref(i)} className="-mx-4 flex items-center gap-4 rounded-xl px-4 py-3 pr-16 transition hover:bg-surface">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${SKILL_STYLE[itemSkill(i)].soft} ${SKILL_STYLE[itemSkill(i)].text}`}>
                    <SkillIcon skill={itemSkill(i)} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-medium ${SKILL_STYLE[itemSkill(i)].text}`}>{itemLabel(i)}</span>
                    <span className={`block text-lg leading-snug transition ${i.done ? "text-muted line-through decoration-muted/50" : ""}`}>{i.title}</span>
                  </span>
                  {i.done ? (
                    <span className={`pop ${SKILL_STYLE[itemSkill(i)].text}`}>✓</span>
                  ) : (
                    <span className="shrink-0 text-sm tabular-nums text-muted">~{itemMinutes(i)} min</span>
                  )}
                </Link>
                {!i.done && i.kind !== "review" && (
                  <button
                    className="link absolute right-0 top-1/2 -translate-y-1/2 opacity-0 transition group-hover:opacity-100"
                    onClick={() => skip(i)}
                    title="Swap for another"
                  >
                    swap
                  </button>
                )}
              </li>
            ))}
            {!plan.items.length && <li className="text-muted">Nothing planned today.</li>}
          </ul>

          <div className="flex items-center gap-6">
            {plan.items.length > 0 && !allDone && (
              <button className="btn-primary px-8 py-3 text-base" onClick={startFocus}>Begin</button>
            )}
            <button className="link" onClick={moreTopic} title="Add the next speaking topic">
              + one more topic
            </button>
            {allDone && (
              <button className="link" onClick={more} title="Add the next episode and the next topic">
                One more round
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
