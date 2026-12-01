"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Plays one stretch of an audio file (a sentence) and stops at its end. Checks the position every frame:
 * the audio "timeupdate" event fires only ~4× a second, which would run 0.25 s into the next sentence.
 *
 * Only one play is alive at a time: a new play() or stop() settles the previous play's promise with false,
 * so a loop waiting on it can never hang, and an old play can never clear the newer one's state.
 */
export function useSegmentPlayer(src: string | null) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const raf = useRef(0);
  const current = useRef<{ token: number; resolve: (finished: boolean) => void } | null>(null);
  const tokens = useRef(0);
  const [playing, setPlaying] = useState<number | null>(null); // the id of the segment playing
  const [position, setPosition] = useState(0); // seconds into the file, ~10 updates a second while playing
  const lastPos = useRef(0);

  /** End the current play (if any) as "not finished". */
  const settle = useCallback(() => {
    cancelAnimationFrame(raf.current);
    const c = current.current;
    current.current = null;
    c?.resolve(false);
  }, []);

  useEffect(() => {
    if (!src) return;
    const a = new Audio(src);
    a.preload = "auto";
    audioRef.current = a;
    return () => {
      settle();
      a.pause();
      audioRef.current = null;
    };
  }, [src, settle]);

  const stop = useCallback(() => {
    settle();
    audioRef.current?.pause();
    setPlaying(null);
  }, [settle]);

  /** Play [start, end) at `rate` (0.75 = slower, same pitch). Resolves true if it reached the end, false if stopped. */
  const play = useCallback(
    (id: number, start: number, end: number, rate = 1) =>
      new Promise<boolean>((resolve) => {
        const a = audioRef.current;
        settle();
        if (!a) return resolve(false);
        const token = ++tokens.current;
        const mine = () => current.current?.token === token;
        current.current = { token, resolve };
        a.pause();
        a.playbackRate = rate;
        a.currentTime = start;
        setPlaying(id);
        const done = (finished: boolean) => {
          if (!mine()) return;
          current.current = null;
          setPlaying(null);
          resolve(finished);
        };
        const tick = (t: number) => {
          if (!mine()) return;
          if (t - lastPos.current > 100) {
            lastPos.current = t;
            setPosition(a.currentTime);
          }
          if (a.paused || a.currentTime >= end || a.ended) {
            const finished = a.currentTime >= end - 0.05 || a.ended;
            setPosition(Math.min(a.currentTime, end));
            if (!a.paused) a.pause();
            return done(finished);
          }
          raf.current = requestAnimationFrame(tick);
        };
        a.play().then(
          () => {
            if (mine()) raf.current = requestAnimationFrame(tick);
          },
          () => done(false), // only clears state if this is still the current play
        );
      }),
    [settle],
  );

  return { play, stop, playing, position };
}
