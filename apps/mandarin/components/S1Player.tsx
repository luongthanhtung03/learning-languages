"use client";

import { useEffect, useRef, useState } from "react";
import { stepKey } from "@/lib/lesson-cycle";
import { useSegmentPlayer } from "./useSegmentPlayer";

const PLAYS = 3; // "Dialogue audio 3×, book closed"
const GAP_S = 3;
const WHOLE = -1; // segment id for "the whole dialogue"

/**
 * S1 blind listening: the whole dialogue 3×, text hidden, then notes on what you understood.
 * Ticks "Dialogue audio 3×" after the third full play, and "Replay" after the replay at the end.
 */
export function S1Player({
  lessonId,
  src,
  duration,
  checks,
  note,
  onTick,
  onNote,
}: {
  lessonId: string;
  src: string;
  duration: number;
  checks: Set<string>;
  note: string;
  onTick: (key: string) => void;
  onNote: (text: string) => void;
}) {
  const { play, stop, playing, position } = useSegmentPlayer(src);
  const storeKey = `s1plays:${lessonId}`;
  const [count, setCount] = useState(() => {
    try {
      return Math.min(PLAYS, Number(sessionStorage.getItem(storeKey)) || 0);
    } catch {
      return 0;
    }
  });
  const [inRow, setInRow] = useState(true);
  const [gap, setGap] = useState<number | null>(null); // seconds until the next play
  // each run gets a number; Stop (or a new run) bumps it, so an older run sees it's stale after every await
  const run = useRef(0);
  const listened = checks.has(stepKey(1, "listen-3x"));
  const replayed = checks.has(stepKey(1, "replay"));

  useEffect(() => {
    try {
      sessionStorage.setItem(storeKey, String(count));
    } catch {}
  }, [storeKey, count]);

  const waitGap = async (me: number) => {
    for (let s = GAP_S; s > 0; s--) {
      if (run.current !== me) return false;
      setGap(s);
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (run.current !== me) return false;
    setGap(null);
    return true;
  };

  const listen = async () => {
    const me = ++run.current;
    let n = count;
    while (n < PLAYS) {
      const finished = await play(WHOLE, 0, duration);
      if (!finished || run.current !== me) return;
      n += 1;
      setCount(n);
      if (n === PLAYS && !listened) onTick(stepKey(1, "listen-3x"));
      if (n === PLAYS || !inRow || !(await waitGap(me))) return;
    }
  };

  const replay = async () => {
    const me = ++run.current;
    if ((await play(WHOLE, 0, duration)) && run.current === me && !replayed) onTick(stepKey(1, "replay"));
  };

  const halt = () => {
    run.current++;
    setGap(null);
    stop();
  };

  const busy = playing !== null || gap !== null;
  const pct = playing !== null ? Math.min(100, (position / duration) * 100) : 0;

  return (
    <div className="mt-4 rounded-xl bg-surface-2 p-4">
      <p className="text-sm text-muted">Book closed. The text stays hidden. Just listen: how many speakers, where, what mood?</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {busy ? (
          <button className="btn-primary" onClick={halt}>
            ■ Stop
          </button>
        ) : count < PLAYS ? (
          <button className="btn-primary" onClick={() => void listen()}>
            ▶ Listen {count + 1}/{PLAYS}
          </button>
        ) : (
          <button className="btn-primary" onClick={() => void replay()} title="Step 5: replay the audio, book still closed">
            ▶ Replay{replayed ? " ✓" : ""}
          </button>
        )}
        <span className="text-sm tabular-nums text-muted">
          {gap !== null ? `next play in ${gap}…` : `${Math.min(count, PLAYS)}/${PLAYS} listens${listened ? " ✓" : ""}`}
        </span>
        {count < PLAYS && (
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-muted">
            <input type="checkbox" checked={inRow} onChange={(e) => setInRow(e.target.checked)} className="accent-[var(--accent)]" />
            play all {PLAYS} in a row
          </label>
        )}
        {count >= PLAYS && (
          <button className="link ml-auto text-xs" onClick={() => setCount(0)}>
            listen 3× again
          </button>
        )}
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-background">
        <div className="h-full bg-accent transition-[width] duration-100" style={{ width: `${pct}%` }} />
      </div>
      <textarea
        defaultValue={note}
        rows={2}
        className="input mt-4 text-sm"
        placeholder="What you understood: speakers, place, mood (no text, no dictionary)"
        onBlur={(e) => e.target.value !== note && onNote(e.target.value)}
      />
    </div>
  );
}
