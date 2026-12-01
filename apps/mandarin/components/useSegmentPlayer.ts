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

  /** Play [start, end) at `rate` (0.75 = slower, same pitch). Resolves when it ends or is stopped. */
  const play = useCallback(
    (id: number, start: number, end: number, rate = 1) =>
      new Promise<void>((resolve) => {
        const a = audioRef.current;
        if (!a) return resolve();
        cancelAnimationFrame(raf.current);
        a.pause();
        a.playbackRate = rate;
        a.currentTime = start;
        setPlaying(id);
        const tick = () => {
          if (a.paused || a.currentTime >= end) {
            if (!a.paused) a.pause();
            setPlaying((p) => (p === id ? null : p));
            return resolve();
          }
          raf.current = requestAnimationFrame(tick);
        };
        a.play().then(() => (raf.current = requestAnimationFrame(tick)), () => {
          setPlaying(null);
          resolve();
        });
      }),
    [],
  );

  return { play, stop, playing };
}
