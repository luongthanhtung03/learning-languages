"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { analyse, analyseUrl, decode, shapeOf } from "@/lib/audio";
import { api } from "@/lib/client";
import type { Attempt, Rating } from "@/lib/db";
import { type DrillGroup, nativeRefHz, nativeUrl } from "@/lib/drills";
import { useFocus } from "./focus-context";
import { useStudyClock } from "./study-clock";
import { type Line, Legend, ToneChart } from "./ToneChart";
import { useRecorder } from "./useRecorder";

const MAX_SECONDS = 4; // a drill is one or two syllables: stop by itself if you forget

type Mine = { attemptId: number | null; shape: number[] | null; url: string; rating: Rating | null };
type Native = { drillId: string; shape: number[] | null; error?: string };

export function Practice({ group }: { group: DrillGroup }) {
  const [idx, setIdx] = useState(0);
  const drill = group.items[idx];
  const [native, setNative] = useState<Native | null>(null);
  const [previous, setPrevious] = useState<{ drillId: string; shape: number[] } | null>(null);
  const [mine, setMine] = useState<Mine | null>(null);
  const [voiceHz, setVoiceHz] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const rec = useRecorder();
  const { paused } = useFocus();
  useStudyClock();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoStop = useRef<ReturnType<typeof setTimeout> | null>(null);

  // native line + your last saved try for this drill
  useEffect(() => {
    let live = true;
    analyseUrl(nativeUrl(drill.audio)).then(
      (a) => live && setNative({ drillId: drill.id, shape: shapeOf(a, nativeRefHz(drill.audio)) }),
      (e: Error) => live && setNative({ drillId: drill.id, shape: null, error: e.message }),
    );
    api<{ attempts: Attempt[]; voiceHz: number | null }>(`/api/attempts?drill=${encodeURIComponent(drill.id)}&limit=1`).then(
      (r) => {
        if (!live) return;
        setVoiceHz(r.voiceHz);
        const last = r.attempts[0];
        setPrevious(last?.shape ? { drillId: drill.id, shape: last.shape } : null);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [drill.id, drill.audio]);

  const play = useCallback((url: string) => {
    audioRef.current?.pause();
    const a = new Audio(url);
    audioRef.current = a;
    void a.play();
  }, []);

  // Timers and async steps read refs, not state: a closure from an older render would see old values.
  // phase: idle → starting (mic prompt) → recording → saving → idle. Drills can only change when idle.
  const phase = useRef<"idle" | "starting" | "recording" | "saving">("idle");
  const recordingDrill = useRef(drill.id); // the drill a recording belongs to, fixed when it starts
  const voiceRef = useRef(voiceHz);
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastUrl = useRef<string | null>(null);
  const { start, stop } = rec;
  useEffect(() => {
    voiceRef.current = voiceHz;
  }, [voiceHz]);
  useEffect(() => {
    lastUrl.current = mine?.url ?? null;
  }, [mine]);

  const cancelAdvance = () => {
    if (advance.current) clearTimeout(advance.current);
    advance.current = null;
  };

  const go = useCallback(
    (to: number) => {
      cancelAdvance();
      if (phase.current !== "idle" || to < 0 || to >= group.items.length) return;
      setMine((m) => {
        if (m) URL.revokeObjectURL(m.url);
        return null;
      });
      setMessage(null);
      setIdx(to);
    },
    [group.items.length],
  );

  const finish = useCallback(async () => {
    if (phase.current !== "recording") return; // the auto-stop and Space can both fire
    phase.current = "saving";
    if (autoStop.current) clearTimeout(autoStop.current);
    autoStop.current = null;
    const drillId = recordingDrill.current;
    try {
      const blob = await stop();
      if (!blob || blob.size === 0) return;
      setBusy("Reading your pitch…");
      const analysis = analyse(await decode(await blob.arrayBuffer()));
      const ref = voiceRef.current ?? analysis.medianHz;
      const shape = ref ? shapeOf(analysis, ref) : null;
      const url = URL.createObjectURL(blob);
      setMine((m) => {
        if (m) URL.revokeObjectURL(m.url);
        return { attemptId: null, shape, url, rating: null };
      });
      setMessage(shape ? null : "No voice found. Speak a bit louder or closer to the mic, then try again.");

      setBusy("Saving…");
      const form = new FormData();
      form.set("drillId", drillId);
      form.set("audio", blob);
      if (analysis.medianHz) form.set("medianHz", String(analysis.medianHz));
      form.set("shape", JSON.stringify(shape));
      const saved = await api<{ attempt: Attempt; voiceHz: number | null }>("/api/attempts", { method: "POST", body: form });
      setVoiceHz(saved.voiceHz);
      setMine((m) => (m && m.url === url ? { ...m, attemptId: saved.attempt.id } : m));
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(null);
      phase.current = "idle";
    }
  }, [stop]);

  const toggleRecord = useCallback(async () => {
    if (phase.current === "recording") return finish();
    if (phase.current !== "idle") return; // waiting for the mic, or still saving
    cancelAdvance();
    phase.current = "starting";
    recordingDrill.current = drill.id;
    audioRef.current?.pause();
    setMessage(null);
    if (await start()) {
      phase.current = "recording";
      autoStop.current = setTimeout(() => void finish(), MAX_SECONDS * 1000);
    } else phase.current = "idle";
  }, [drill.id, start, finish]);

  const rate = useCallback(
    async (rating: Rating) => {
      if (!mine?.attemptId || phase.current !== "idle") return;
      setMine({ ...mine, rating });
      await api(`/api/attempts/${mine.attemptId}`, { method: "PATCH", json: { rating } }).catch((e: Error) => setMessage(e.message));
      cancelAdvance();
      if (rating === "good" && idx < group.items.length - 1) advance.current = setTimeout(() => go(idx + 1), 350);
    },
    [mine, idx, group.items.length, go],
  );

  useEffect(
    () => () => {
      if (autoStop.current) clearTimeout(autoStop.current);
      cancelAdvance();
      if (lastUrl.current) URL.revokeObjectURL(lastUrl.current);
    },
    [],
  );

  // keyboard: Space record/stop · N native · Y yours · G good · A again · ← →
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // e.repeat: holding Space would otherwise stop the recording it just started
      if (paused || e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey) return;
      const k = e.key.toLowerCase();
      if (k === " ") {
        e.preventDefault();
        void toggleRecord();
      } else if (k === "n") play(nativeUrl(drill.audio));
      else if (k === "y" && mine) play(mine.url);
      else if (k === "g") void rate("good");
      else if (k === "a") void rate("again");
      else if (k === "arrowright") go(idx + 1);
      else if (k === "arrowleft") go(idx - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, toggleRecord, play, drill.audio, mine, rate, go, idx]);

  const lines: Line[] = [];
  if (previous?.drillId === drill.id && !mine) lines.push({ kind: "previous", shape: previous.shape });
  if (native?.drillId === drill.id && native.shape) lines.push({ kind: "native", shape: native.shape });
  if (mine?.shape) lines.push({ kind: "you", shape: mine.shape });

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-xl font-medium tracking-tight">{group.title}</h1>
        <span className="text-sm text-muted">
          {idx + 1} / {group.items.length}
        </span>
      </div>
      <p className="mt-1.5 max-w-2xl text-sm text-muted">{group.note}</p>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {group.items.map((d, i) => (
          <button key={d.id} onClick={() => go(i)} className={`rounded-full px-2.5 py-1 text-sm transition ${i === idx ? "bg-accent text-background" : "bg-surface-2 text-muted hover:text-foreground"}`}>
            {d.text}
          </button>
        ))}
      </div>

      <section className="card mt-6 p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-5xl font-medium tracking-tight">{drill.text}</div>
            <div className="mt-2 text-lg text-muted">
              {drill.pinyin !== drill.text && drill.pinyin}
              {drill.said && <span className="ml-2 text-sm text-warn">{drill.said}</span>}
            </div>
          </div>
          <Legend />
        </div>

        <div className="mt-4">
          <ToneChart lines={lines} />
          {native?.drillId === drill.id && native.error && <p className="text-sm text-bad">Native audio: {native.error}</p>}
          {native?.drillId === drill.id && !native.error && !native.shape && <p className="text-sm text-muted">No pitch found in the native audio.</p>}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button className="btn" onClick={() => play(nativeUrl(drill.audio))}>
            ▶ Native <span className="kbd">N</span>
          </button>
          <button className={rec.recording ? "btn-primary bg-bad!" : "btn-primary"} onClick={() => void toggleRecord()} disabled={!!busy}>
            {rec.recording ? "■ Stop" : "● Record"} <span className="kbd">Space</span>
          </button>
          <button className="btn" onClick={() => mine && play(mine.url)} disabled={!mine}>
            ▶ Yours <span className="kbd">Y</span>
          </button>
          <span className="mx-2 h-5 w-px bg-line" />
          <button className={`btn ${mine?.rating === "good" ? "bg-ok-soft text-ok!" : ""}`} onClick={() => void rate("good")} disabled={!mine?.attemptId}>
            Good <span className="kbd">G</span>
          </button>
          <button className={`btn ${mine?.rating === "again" ? "bg-bad-soft text-bad!" : ""}`} onClick={() => void rate("again")} disabled={!mine?.attemptId}>
            Again <span className="kbd">A</span>
          </button>
          <span className="ml-auto flex gap-1">
            <button className="btn" onClick={() => go(idx - 1)} disabled={idx === 0} aria-label="Previous drill">
              ←
            </button>
            <button className="btn" onClick={() => go(idx + 1)} disabled={idx === group.items.length - 1} aria-label="Next drill">
              →
            </button>
          </span>
        </div>

        <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          <div className={`h-full transition-[width] duration-75 ${rec.recording ? "bg-bad" : "bg-muted/40"}`} style={{ width: `${Math.round(rec.level * 100)}%` }} />
        </div>
        <div className="mt-2 min-h-5 text-sm">
          {rec.error && <span className="text-bad">Microphone: {rec.error}</span>}
          {busy && <span className="text-muted">{busy}</span>}
          {message && <span className="text-warn">{message}</span>}
        </div>
      </section>

      <p className="mt-4 text-xs text-muted">
        {voiceHz
          ? `Your normal voice: ${Math.round(voiceHz)} Hz (from your recent recordings). Lines show shape around each speaker's normal voice.`
          : "Measuring your normal voice: until you have 5 recordings, your line's height is only a guess. Its shape is still right."}{" "}
        Look at the shape first: flat, rising, dipping, falling.
      </p>
    </div>
  );
}
