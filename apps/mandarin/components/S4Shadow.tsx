"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { type Sentence, type Shadow, stepKey } from "@/lib/lesson-cycle";
import { useFocus } from "./focus-context";
import { useRecorder } from "./useRecorder";
import { useSegmentPlayer } from "./useSegmentPlayer";

// The S4 stages from chinese-self-study-plan.md, per sentence
const STAGES = [
  { id: "A", step: "a-silent", rate: 1, text: true, target: 2, how: "Read along silently." },
  { id: "B", step: "b-slow", rate: 0.75, text: true, target: 3, how: "Speak along, slowly (3–5×)." },
  { id: "C", step: "c-normal", rate: 1, text: true, target: 5, how: "Speak along at full speed. Don't live at 0.75×." },
  { id: "D", step: "d-lag", rate: 1, text: true, target: 5, how: "Start speaking 1 second after the speaker." },
  { id: "E", step: "e-no-text", rate: 1, text: false, target: 3, how: "No text: speak along from memory." },
] as const;
type StageId = (typeof STAGES)[number]["id"] | "REC";
const GAP_MS = 1000;
const MIN_TAKES = 2; // "Fix the single worst thing only. Re-record." → at least 2 takes per sentence

type Progress = Record<number, Partial<Record<StageId, number>>>; // sentence → stage → full plays
type Take = { id: number | null; url: string; note: string };

/**
 * S4 shadowing, sentence by sentence: stages A–E, then record yourself and compare by ear
 * (native → yours, back to back) and write down the single worst thing. No pitch lines:
 * whole-sentence lines were tested and can mislead (see mandarin-app-plan.md).
 */
export function S4Shadow({
  lessonId,
  src,
  sentences,
  shadows,
  checks,
  onTick,
  onRecorded,
}: {
  lessonId: string;
  src: string;
  sentences: Sentence[];
  shadows: Shadow[];
  checks: Set<string>;
  onTick: (key: string) => void;
  onRecorded: () => void;
}) {
  const { paused } = useFocus();
  const { play, stop, playing } = useSegmentPlayer(src);
  const rec = useRecorder();
  // the key includes the sentence boundaries: after a new split, old counts don't carry over to other sentences
  const storeKey = `s4:${lessonId}:${sentences.map((s) => s.start.toFixed(2)).join(",")}`;
  const [progress, setProgress] = useState<Progress>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storeKey) ?? "{}") as Progress;
    } catch {
      return {};
    }
  });
  const [idx, setIdx] = useState(0);
  const sentence = sentences[idx];
  const done = (i: number, st: StageId) => (progress[i]?.[st] ?? 0);
  const firstOpen = (i: number): StageId => STAGES.find((s) => done(i, s.id) < s.target)?.id ?? "REC";
  const [stage, setStage] = useState<StageId>(() => firstOpen(0));
  const [looping, setLooping] = useState(false);
  const [take, setTake] = useState<Take | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // each run gets a number; Stop, a new run or a sentence switch bumps it, so an older run sees it's stale after every await
  const run = useRef(0);
  const ticked = useRef(new Set<string>()); // ticks already sent: one POST per tick, and an untick isn't undone
  const autoStop = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mine = useRef<HTMLAudioElement | null>(null);
  const saved = shadows.find((s) => s.idx === idx) ?? null;
  const conf = STAGES.find((s) => s.id === stage);

  useEffect(() => {
    try {
      sessionStorage.setItem(storeKey, JSON.stringify(progress));
    } catch {}
  }, [storeKey, progress]);

  // a stage's checklist step ticks when every sentence has reached its target
  useEffect(() => {
    const tick = (key: string) => {
      if (checks.has(key) || ticked.current.has(key)) return;
      ticked.current.add(key);
      onTick(key);
    };
    for (const s of STAGES) if (sentences.every((x) => done(x.idx, s.id) >= s.target)) tick(stepKey(4, s.step));
    if (sentences.length && sentences.every((x) => (shadows.find((sh) => sh.idx === x.idx)?.takes ?? 0) >= MIN_TAKES)) tick(stepKey(4, "record-e"));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `done` reads `progress`, which is listed
  }, [progress, shadows, sentences, checks, onTick]);

  const halt = useCallback(() => {
    run.current++;
    setLooping(false);
    stop();
    mine.current?.pause();
  }, [stop]);

  const goTo = (i: number) => {
    if (i < 0 || i >= sentences.length || rec.recording) return;
    halt();
    if (take) URL.revokeObjectURL(take.url);
    setTake(null);
    setMessage(null);
    setIdx(i);
    setStage(firstOpen(i));
  };

  /** Play the sentence at this stage's speed until the target count, 1 s apart. */
  const loop = async () => {
    if (!conf || !sentence) return;
    const me = ++run.current;
    const i = idx, c = conf, s = sentence; // this run's sentence and stage, whatever the screen shows later
    setLooping(true);
    let n = done(i, c.id);
    while (run.current === me) {
      const finished = await play(i, s.start, s.end, c.rate);
      if (!finished || run.current !== me) break;
      n += 1;
      const count = n;
      setProgress((p) => ({ ...p, [i]: { ...p[i], [c.id]: count } }));
      if (n >= c.target) {
        setStage(STAGES[STAGES.findIndex((x) => x.id === c.id) + 1]?.id ?? "REC");
        break;
      }
      await new Promise((r) => setTimeout(r, GAP_MS));
    }
    if (run.current === me) setLooping(false);
  };

  const finishRecording = async () => {
    if (autoStop.current) clearTimeout(autoStop.current);
    const blob = await rec.stop();
    if (!blob || !blob.size) return;
    const url = URL.createObjectURL(blob);
    if (take) URL.revokeObjectURL(take.url);
    setTake({ id: null, url, note: "" });
    try {
      const form = new FormData();
      form.set("idx", String(idx));
      form.set("audio", blob);
      const { id } = await api<{ id: number }>(`/api/lessons/${encodeURIComponent(lessonId)}/shadows`, { method: "POST", body: form });
      setTake((t) => (t && t.url === url ? { ...t, id } : t));
      onRecorded();
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  const toggleRecord = async () => {
    if (rec.recording) return finishRecording();
    halt();
    setMessage(null);
    if (await rec.start()) {
      const maxMs = ((sentence.end - sentence.start) * 2 + 2) * 1000; // twice the sentence, plus room to start
      autoStop.current = setTimeout(() => void finishRecording(), maxMs);
    }
  };

  /** Native, then yours, back to back: the comparison the plan asks for. */
  const compare = async () => {
    const url = take?.url ?? (saved ? `/api/shadows/${saved.id}/audio` : null);
    if (!url || !sentence) return;
    const me = ++run.current;
    if (!(await play(idx, sentence.start, sentence.end)) || run.current !== me) return;
    await new Promise((r) => setTimeout(r, 400));
    if (run.current !== me) return;
    mine.current?.pause();
    mine.current = new Audio(url);
    void mine.current.play();
  };

  const playMine = () => {
    const url = take?.url ?? (saved ? `/api/shadows/${saved.id}/audio` : null);
    if (!url) return;
    halt();
    mine.current = new Audio(url);
    void mine.current.play();
  };

  const saveNote = async (note: string) => {
    const id = take ? take.id : saved?.id; // a fresh take without an id is still uploading: don't write on the old one
    if (!id) return;
    await api(`/api/shadows/${id}`, { method: "PATCH", json: { note } }).catch((e: Error) => setMessage(e.message));
    onRecorded();
  };

  useEffect(
    () => () => {
      if (autoStop.current) clearTimeout(autoStop.current);
      mine.current?.pause();
    },
    [],
  );

  // keyboard: Space play/stop · R record/stop · ← → sentence
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || e.repeat || e.metaKey || e.ctrlKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === " ") {
        e.preventDefault();
        if (stage === "REC") void toggleRecord();
        else if (looping || playing !== null) halt();
        else void loop();
      } else if (k === "r" && stage === "REC") void toggleRecord();
      else if (k === "arrowright") goTo(idx + 1);
      else if (k === "arrowleft") goTo(idx - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!sentence) return null;
  const showText = stage === "REC" ? false : conf?.text;
  const hasTake = !!take || !!saved;

  return (
    <div className="mt-4 rounded-xl bg-surface-2 p-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {sentences.map((s, i) => {
          const complete = (shadows.find((sh) => sh.idx === s.idx)?.takes ?? 0) >= MIN_TAKES;
          return (
            <button
              key={s.idx}
              onClick={() => goTo(i)}
              className={`h-7 min-w-7 rounded-full px-2 text-xs transition ${i === idx ? "bg-accent text-background" : complete ? "bg-ok-soft text-ok" : "bg-background text-muted hover:text-foreground"}`}
              aria-label={`Sentence ${i + 1}`}
            >
              {i + 1}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {[...STAGES.map((s) => s.id), "REC" as const].map((id) => {
          const c = STAGES.find((s) => s.id === id);
          const n = done(idx, id);
          return (
            <button
              key={id}
              onClick={() => !looping && !rec.recording && setStage(id)}
              className={`rounded-full px-3 py-1 text-xs transition ${stage === id ? "bg-foreground text-background" : "bg-background text-muted hover:text-foreground"}`}
            >
              {id === "REC" ? `Record ${Math.min(saved?.takes ?? 0, MIN_TAKES)}/${MIN_TAKES}${(saved?.takes ?? 0) >= MIN_TAKES ? " ✓" : ""}` : `${id} ${Math.min(n, c!.target)}/${c!.target}${n >= c!.target ? " ✓" : ""}`}
            </button>
          );
        })}
      </div>

      <p className={`mt-5 text-2xl leading-relaxed ${showText ? "" : "select-none blur-md"}`} aria-hidden={!showText}>
        {sentence.text}
      </p>
      <p className="mt-2 text-sm text-muted">
        {stage === "REC" ? "Record yourself, text hidden. Compare native → yours, write the single worst thing, fix only that, record again." : `${conf!.how} · ${conf!.rate}×`}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {stage !== "REC" ? (
          looping || playing !== null ? (
            <button className="btn-primary" onClick={halt}>
              ■ Stop <span className="kbd">Space</span>
            </button>
          ) : (
            <button className="btn-primary" onClick={() => void loop()}>
              ▶ Play {conf!.target - Math.min(done(idx, conf!.id), conf!.target) || conf!.target}× <span className="kbd">Space</span>
            </button>
          )
        ) : (
          <>
            <button className={rec.recording ? "btn-primary bg-bad!" : "btn-primary"} onClick={() => void toggleRecord()}>
              {rec.recording ? "■ Stop" : "● Record"} <span className="kbd">R</span>
            </button>
            <button className="btn" onClick={() => void compare()} disabled={!hasTake || rec.recording}>
              ▶ Native → yours
            </button>
            <button className="btn" onClick={playMine} disabled={!hasTake || rec.recording}>
              ▶ Yours
            </button>
          </>
        )}
        <span className="ml-auto flex gap-1">
          <button className="btn" onClick={() => goTo(idx - 1)} disabled={idx === 0} aria-label="Previous sentence">
            ←
          </button>
          <button className="btn" onClick={() => goTo(idx + 1)} disabled={idx === sentences.length - 1} aria-label="Next sentence">
            →
          </button>
        </span>
      </div>

      {stage === "REC" && (
        <>
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-background" aria-hidden>
            <div className={`h-full transition-[width] duration-75 ${rec.recording ? "bg-bad" : "bg-muted/40"}`} style={{ width: `${Math.round(rec.level * 100)}%` }} />
          </div>
          {hasTake && (
            <input
              key={take ? take.url : (saved?.id ?? "none")}
              disabled={!!take && take.id === null}
              defaultValue={take ? take.note : (saved?.note ?? "")}
              className="input mt-4 text-sm"
              placeholder="The single worst thing (e.g. 学 tone too flat, 汉 -n too long). Fix only that, then record again."
              onBlur={(e) => void saveNote(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />
          )}
        </>
      )}
      {(rec.error || message) && <p className="mt-2 text-sm text-bad">{rec.error ? `Microphone: ${rec.error}` : message}</p>}
    </div>
  );
}
