"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/client";
import { groupById } from "@/lib/drills";
import type { PlanItem, TodayPlan } from "@/lib/plan";
import { FocusContext } from "./focus-context";
import { Lesson } from "./Lesson";
import { Lessons } from "./Lessons";
import { Practice } from "./Practice";
import { Progress } from "./Progress";
import { Quiz } from "./Quiz";
import { SessionTimer } from "./SessionTimer";
import { useStudyClock } from "./study-clock";

const HOLD_MS = 5000;

// Fullscreen may already be on when this page mounts (started from Today), so remember it outside React
let enteredOnce = false;
const getEntered = () => (enteredOnce ||= !!document.fullscreenElement);

function subscribeFullscreen(cb: () => void) {
  document.addEventListener("fullscreenchange", cb);
  return () => document.removeEventListener("fullscreenchange", cb);
}

/**
 * Fullscreen room with only today's plan. Browsers always let Esc leave fullscreen,
 * so leaving pauses everything behind a "return" screen instead (same as the English app).
 */
export function FocusRoom() {
  const router = useRouter();
  const [plan, setPlan] = useState<TodayPlan | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isFull = useSyncExternalStore(subscribeFullscreen, () => !!document.fullscreenElement, () => false);
  const entered = useSyncExternalStore(subscribeFullscreen, getEntered, () => false);

  useEffect(() => {
    api<TodayPlan>("/api/plan").then(
      (p) => {
        setPlan(p);
        setActive((a) => a ?? (p.items.find((i) => !i.done) ?? p.items[0])?.key ?? null);
      },
      (e: Error) => setError(e.message),
    );
  }, []);

  // leaving fullscreen silences any audio that is playing
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) document.querySelectorAll("audio").forEach((a) => a.pause());
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const allDone = !!plan?.items.length && plan.items.every((i) => i.done);

  // warn before closing the tab mid-session
  useEffect(() => {
    if (!entered || allDone) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [entered, allDone]);

  /** Tick an item off and move to the next one not done. */
  const markDone = useCallback(async (key: string, day: string) => {
    try {
      const p = await api<TodayPlan>("/api/plan", { method: "POST", json: { action: "done", key, done: true, day } });
      setPlan(p);
      const at = p.items.findIndex((i) => i.key === key);
      const next = [...p.items.slice(at + 1), ...p.items.slice(0, at)].find((i) => !i.done);
      if (next) setActive(next.key);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const enter = () => void document.documentElement.requestFullscreen().catch(() => {});
  const leave = async () => {
    enteredOnce = false;
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    router.push("/");
  };

  const paused = entered && !isFull;
  const current = plan?.items.find((i) => i.key === active) ?? null;

  if (!entered)
    return (
      <Gate title="Focus" button="Enter" onClick={enter}>
        Fullscreen, only today&apos;s plan. Leaving fullscreen pauses everything.
      </Gate>
    );

  return (
    <FocusContext.Provider value={{ inFocus: true, paused }}>
      <div className="flex min-h-screen flex-col bg-background">
        <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-4xl items-center gap-6 px-6">
            <div className="flex flex-1 gap-5 overflow-x-auto">
              {plan?.items.map((i) => (
                <button
                  key={i.key}
                  onClick={() => setActive(i.key)}
                  className={`relative flex shrink-0 items-center gap-2 py-1 text-sm transition ${i.key === active ? "text-foreground" : "text-muted hover:text-foreground"}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full transition-colors duration-500 ${i.done ? "bg-ok" : i.key === active ? "bg-accent" : "bg-line"} ${i.key === active && !i.done ? "ring-2 ring-line ring-offset-2 ring-offset-background" : ""}`}
                  />
                  {i.title}
                </button>
              ))}
            </div>
            {allDone ? (
              <button className="btn-primary" onClick={leave}>
                Leave
              </button>
            ) : (
              <HoldButton onDone={leave} />
            )}
          </div>
        </header>

        <div className={`transition duration-500 ${paused ? "pointer-events-none select-none blur-md" : ""}`} aria-hidden={paused}>
          {error && <p className="mx-auto max-w-4xl px-6 pt-6 text-sm text-bad">{error}</p>}
          {allDone && (
            <div className="enter mx-auto max-w-4xl px-6 pt-10">
              <p className="text-2xl font-light">
                Done for today<span className="text-accent">.</span>
              </p>
            </div>
          )}
          {current ? (
            <FocusItem key={current.key} item={current} onDone={() => plan && markDone(current.key, plan.date)} />
          ) : (
            plan && <p className="p-8 text-center text-muted">Nothing planned today.</p>
          )}
        </div>

        {paused && (
          <div className="fade fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-6 backdrop-blur-sm">
            <div className="enter-stagger max-w-md space-y-5 text-center">
              <h2 className="text-4xl font-semibold tracking-tight">Paused</h2>
              <p className="text-muted">Audio and in-app study time are stopped. Timers for work outside the app keep running.</p>
              <button className="btn-primary px-8 py-3 text-base" onClick={enter} autoFocus>
                Return
              </button>
            </div>
          </div>
        )}
      </div>
    </FocusContext.Provider>
  );
}

function FocusItem({ item, onDone }: { item: PlanItem; onDone: () => void }) {
  const group = item.kind === "drills" && item.href ? groupById(item.href.split("/").pop() ?? "") : undefined;
  // "/lessons/<id>?s=<session>"
  const lessonLink = item.kind === "lesson" && item.href ? new URL(item.href, "http://x") : null;
  const lessonId = lessonLink?.pathname.split("/").pop();
  const inApp = item.kind === "quiz" || item.kind === "review" || item.kind === "lessons" || group || lessonId;
  return (
    <main className="enter mx-auto w-full max-w-4xl px-6 py-10">
      {inApp ? (
        <>
          {item.kind === "quiz" && <Quiz />}
          {item.kind === "review" && (
            <>
              <CountTime />
              <Progress />
            </>
          )}
          {group && <Practice group={group} />}
          {lessonId && <Lesson id={lessonId} initialSession={Number(lessonLink?.searchParams.get("s")) || undefined} />}
          {item.kind === "lessons" && <LessonsInRoom />}
          <DoneBar item={item} onDone={onDone} />
        </>
      ) : (
        // outside the app: Pleco, YouTube, the tutor
        <OutsideTimer item={item} onDone={onDone} />
      )}
    </main>
  );
}

function DoneBar({ item, onDone }: { item: PlanItem; onDone: () => void }) {
  return (
    <div className="mt-10 flex items-center justify-between border-t border-line pt-5 text-sm text-muted">
      <span>
        {item.title} · about {item.minutes} min
      </span>
      {item.done ? (
        <span className="text-ok">✓ Done</span>
      ) : (
        <button className="btn-primary" onClick={onDone}>
          Mark done
        </button>
      )}
    </div>
  );
}

/** For work done outside the app: the steps, a countdown that keeps running when you leave fullscreen, and "Done". */
function OutsideTimer({ item, onDone }: { item: PlanItem; onDone: () => void }) {
  return (
    <div className="mx-auto max-w-xl pt-8 text-center">
      <p className="text-sm text-muted">Outside the app</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{item.title}</h1>
      <p className="mt-3 text-muted">{item.detail}</p>
      <div className="mt-10">
        <SessionTimer minutes={item.minutes} storeKey={item.key} />
      </div>
      <div className="mt-6 flex justify-center">
        {item.done ? (
          <span className="btn text-ok">✓ Done</span>
        ) : (
          <button className="btn-primary" onClick={onDone}>
            Done
          </button>
        )}
      </div>
    </div>
  );
}

/** The lesson list, but opening a lesson stays inside the focus room (a link would leave it). */
function LessonsInRoom() {
  const [open, setOpen] = useState<string | null>(null);
  if (!open) return <Lessons onOpen={setOpen} />;
  return (
    <>
      <button className="link mb-6" onClick={() => setOpen(null)}>
        ← Lessons
      </button>
      <Lesson id={open} />
    </>
  );
}

/** Counts in-app study time for pages that don't count it themselves (the review page). */
function CountTime() {
  useStudyClock();
  return null;
}

/** Escape hatch: hold for 5 seconds to end the session early. */
function HoldButton({ onDone }: { onDone: () => void }) {
  const [progress, setProgress] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const start = () => {
    const t0 = Date.now();
    clearInterval(timer.current);
    timer.current = setInterval(() => {
      const p = (Date.now() - t0) / HOLD_MS;
      setProgress(Math.min(p, 1));
      if (p >= 1) {
        clearInterval(timer.current);
        onDone();
      }
    }, 50);
  };
  const cancel = () => {
    clearInterval(timer.current);
    setProgress(0);
  };
  useEffect(() => () => clearInterval(timer.current), []);
  return (
    <button
      className="relative shrink-0 select-none py-1 text-xs text-muted transition hover:text-foreground"
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      title="Hold for 5 seconds to end the session early"
    >
      {progress > 0 ? "keep holding…" : "hold to leave"}
      <span className="absolute inset-x-0 bottom-0 h-px origin-left bg-accent" style={{ transform: `scaleX(${progress})` }} />
    </button>
  );
}

function Gate({ title, button, onClick, children }: { title: string; button: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="enter-stagger max-w-md space-y-5 text-center">
        <h1 className="text-5xl font-semibold tracking-tight">{title}</h1>
        <p className="text-muted">{children}</p>
        <button className="btn-primary px-8 py-3 text-base" onClick={onClick}>
          {button}
        </button>
      </div>
    </div>
  );
}
