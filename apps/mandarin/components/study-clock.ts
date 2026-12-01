"use client";

import { useEffect, useRef } from "react";
import { useFocus } from "./focus-context";

const IDLE_MS = 120_000;
const FLUSH_S = 30;
// A hidden tab's timers can run only once a minute (Chrome throttling), so count the real time between ticks,
// not the ticks. Gaps longer than this (the laptop slept) don't count.
const MAX_GAP_S = 120;

function send(seconds: number, beacon: boolean) {
  if (!seconds) return;
  const body = JSON.stringify({ seconds });
  if (beacon && navigator.sendBeacon?.("/api/time", body)) return;
  void fetch("/api/time", { method: "POST", body, keepalive: true }).catch(() => {});
}

/**
 * Counts study seconds into today's total. Two ways (adapted from the English app):
 * - in the app ({ running } not given): the tab is visible, focus isn't paused, and you clicked or typed in the last 2 min
 * - outside the app ({ running }): only while its timer runs, even if you leave fullscreen to open YouTube or a book
 */
export function useStudyClock(opts: { running?: boolean } = {}) {
  const { paused } = useFocus();
  const timerMode = opts.running !== undefined;
  const live = useRef({ paused, running: !!opts.running });
  useEffect(() => {
    live.current = { paused, running: !!opts.running };
  }, [paused, opts.running]);

  useEffect(() => {
    let lastInput = Date.now();
    let lastTick = Date.now();
    let pending = 0;
    const onInput = () => (lastInput = Date.now());
    const flush = (beacon: boolean) => {
      send(pending, beacon);
      pending = 0;
    };
    const onHide = () => document.visibilityState === "hidden" && flush(true);
    const onPageHide = () => flush(true);

    const timer = setInterval(() => {
      const now = Date.now();
      const gap = Math.min(MAX_GAP_S, (now - lastTick) / 1000);
      lastTick = now;
      const { paused, running } = live.current;
      if (timerMode) {
        if (!running) return;
      } else if (document.visibilityState !== "visible" || paused || now - lastInput > IDLE_MS) return;
      pending += gap;
      if (pending >= FLUSH_S) flush(false);
    }, 1000);

    const events = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, onInput, { passive: true }));
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, onInput));
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      flush(true);
    };
  }, [timerMode]);
}
