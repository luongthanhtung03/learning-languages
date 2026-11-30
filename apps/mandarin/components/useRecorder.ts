"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Microphone stream + MediaRecorder with a live input level (simplified from the English app's recorder). */
export function useRecorder() {
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);

  const prepare = useCallback(async () => {
    if (streamRef.current) return true;
    try {
      // no echo cancellation: it can bend pitch; auto gain keeps quiet tone 3s detectable
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      setReady(true);
      setError(null);
      return true;
    } catch (e) {
      setError((e as Error).message || "Microphone blocked");
      return false;
    }
  }, []);

  // live level meter so you can see the mic is working
  useEffect(() => {
    if (!ready || !streamRef.current) return;
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(streamRef.current).connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    let raf = 0;
    let lastSet = 0;
    const tick = (t: number) => {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      if (t - lastSet > 80) {
        lastSet = t;
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      void ctx.close();
    };
  }, [ready]);

  useEffect(
    () => () => {
      if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const start = useCallback(async () => {
    if (!(await prepare()) || !streamRef.current) return false;
    chunksRef.current = [];
    const rec = new MediaRecorder(streamRef.current);
    rec.ondataavailable = (e) => {
      if (e.data.size) chunksRef.current.push(e.data);
    };
    rec.start();
    recRef.current = rec;
    setRecording(true);
    return true;
  }, [prepare]);

  const stop = useCallback(
    () =>
      new Promise<Blob | null>((resolve) => {
        const rec = recRef.current;
        setRecording(false);
        if (!rec || rec.state === "inactive") return resolve(null);
        rec.onstop = () => resolve(new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" }));
        rec.stop();
      }),
    [],
  );

  return { prepare, ready, recording, error, level, start, stop };
}
