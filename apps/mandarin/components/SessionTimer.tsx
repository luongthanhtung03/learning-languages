"use client";

import { useEffect, useRef, useState } from "react";
import { useStudyClock } from "./study-clock";

/**
 * Countdown for work done away from the screen (book, notebook, YouTube, Pleco, a tutor).
 * It keeps running when focus is paused: leaving fullscreen is how you get to that work.
 * Running time counts as study time.
 */
export function SessionTimer({ minutes, storeKey, big = true }: { minutes: number; storeKey: string; big?: boolean }) {
  const total = minutes * 60;
  // remembered per item for this browser session: switching to another item and back keeps the countdown
  const [left, setLeft] = useState(() => {
    try {
      const raw = sessionStorage.getItem(`timer:${storeKey}`);
      const saved = Number(raw);
      return raw !== null && saved >= 0 && saved <= total ? saved : total;
    } catch {
      return total;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(`timer:${storeKey}`, String(Math.ceil(left)));
    } catch {}
  }, [storeKey, left]);
  const [running, setRunning] = useState(false);
  const last = useRef(0);
  useStudyClock({ running: running && left > 0 });

  useEffect(() => {
    if (!running) return;
    last.current = performance.now();
    const id = setInterval(() => {
      const t = performance.now();
      const dt = (t - last.current) / 1000;
      last.current = t;
      setLeft((l) => {
        const next = Math.max(0, l - dt);
        if (next === 0) setRunning(false);
        return next;
      });
    }, 250);
    return () => clearInterval(id);
  }, [running]);

  if (total <= 0) return null;
  const finished = left <= 0;
  const shown = Math.ceil(left);
  const clock = `${Math.floor(shown / 60)}:${String(shown % 60).padStart(2, "0")}`;
  const button = !finished && (
    <button className="btn" onClick={() => setRunning((r) => !r)}>
      {running ? "Pause" : left < total ? "Resume" : "Start timer"}
    </button>
  );

  if (!big)
    return (
      <div className="flex items-center gap-3">
        <span className={`font-mono text-lg tabular-nums ${finished ? "text-ok" : running ? "" : "text-muted"}`}>{clock}</span>
        {button}
      </div>
    );
  return (
    <div>
      <p className={`font-mono text-7xl tabular-nums ${finished ? "text-ok" : ""}`}>{clock}</p>
      <div className="mx-auto mt-4 h-1 max-w-sm overflow-hidden rounded-full bg-surface-2">
        <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${(1 - left / total) * 100}%` }} />
      </div>
      <div className="mt-6 flex justify-center">{button}</div>
    </div>
  );
}
