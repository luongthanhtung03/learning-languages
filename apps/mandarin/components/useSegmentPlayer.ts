"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Plays one stretch of an audio file (a sentence) and stops at its end. Checks the position every frame:
 * the audio "timeupdate" event fires only ~4× a second, which would run 0.25 s into the next sentence.
 */
export function useSegmentPlayer(src: string | null) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const raf = useRef(0);
  const [playing, setPlaying] = useState<number | null>(null); // the id of the segment playing
  const [position, setPosition] = useState(0); // seconds into the file, ~10 updates a second while playing
  const lastPos = useRef(0);

  useEffect(() => {
    if (!src) return;
    const a = new Audio(src);
    a.preload = "auto";
    audioRef.current = a;
    return () => {
      cancelAnimationFrame(raf.current);
      a.pause();
      audioRef.current = null;
    };
  }, [src]);

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    audioRef.current?.pause();
    setPlaying(null);
  }, []);

  /** Play [start, end) at `rate` (0.75 = slower, same pitch). Resolves true if it reached the end, false if stopped. */
  const play = useCallback(
    (id: number, start: number, end: number, rate = 1) =>
      new Promise<boolean>((resolve) => {
        const a = audioRef.current;
        if (!a) return resolve(false);
        cancelAnimationFrame(raf.current);
        a.pause();
        a.playbackRate = rate;
        a.currentTime = start;
        setPlaying(id);
        const tick = (t: number) => {
          if (t - lastPos.current > 100) {
            lastPos.current = t;
            setPosition(a.currentTime);
          }
          if (a.paused || a.currentTime >= end || a.ended) {
            const finished = a.currentTime >= end - 0.05 || a.ended;
            setPosition(Math.min(a.currentTime, end));
            if (!a.paused) a.pause();
            setPlaying((p) => (p === id ? null : p));
            return resolve(finished);
          }
          raf.current = requestAnimationFrame(tick);
        };
        a.play().then(
          () => (raf.current = requestAnimationFrame(tick)),
          () => {
            setPlaying(null);
            resolve(false);
          },
        );
      }),
    [],
  );

  return { play, stop, playing, position };
}
