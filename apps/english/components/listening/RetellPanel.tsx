"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { Retell } from "@/lib/listening/retell";
import { termRegex } from "@/lib/listening/vocab";
import type { EpisodeDetail, UnknownWord } from "@/lib/types";
import type { WhisperJob } from "@/lib/whisper";
import { useFocus } from "../focus-context";
import { CountdownRing, MicLevel, StatsTable } from "../speaking/bits";
import { fmtClock, useCountdown, useRecorder } from "../speaking/hooks";

const SECONDS = 60;

type Phase = "ready" | "record" | "saving" | "done";

/**
 * Retell the episode aloud in a minute, as if to a friend who didn't hear it.
 * It turns what you understood into something you can say, and shows which new words made it in.
 */
export function RetellPanel({ ep }: { ep: EpisodeDetail }) {
  const { paused } = useFocus();
  const mic = useRecorder();
  const { pause: pauseMic, resume: resumeMic } = mic;
  const [phase, setPhase] = useState<Phase>("ready");
  const [retells, setRetells] = useState<Retell[]>([]);
  const [job, setJob] = useState<WhisperJob | null>(null);
  const [marked, setMarked] = useState<UnknownWord[]>([]);
  const startedAt = useRef(0);

  const load = useCallback(async () => {
    const r = await api<{ retells: Retell[]; job: WhisperJob | null }>(`/api/episodes/${ep.id}/retell`);
    setRetells(r.retells);
    setJob(r.job);
    return r;
  }, [ep.id]);

  useEffect(() => {
    api<{ retells: Retell[]; job: WhisperJob | null }>(`/api/episodes/${ep.id}/retell`).then((r) => {
      setRetells(r.retells);
      setJob(r.job);
    });
    api<{ words: UnknownWord[] }>(`/api/episodes/${ep.id}/words`).then((r) => setMarked(r.words));
  }, [ep.id]);

  // poll while Whisper works on the latest retelling
  const pending = retells.some((r) => r.status === "pending");
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(() => void load(), 2000);
    return () => clearInterval(id);
  }, [pending, load]);

  useEffect(() => {
    if (phase !== "record") return;
    if (paused) pauseMic();
    else resumeMic();
  }, [paused, phase, pauseMic, resumeMic]);

  // the words worth using: the ones you marked, then the episode's own list
  const targets = useMemo(() => {
    const seen = new Set<string>();
    return [...marked.map((w) => w.term), ...ep.vocab.map((v) => v.term)].filter((t) => {
      const k = t.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 8);
  }, [marked, ep.vocab]);

  const start = async () => {
    if (!(await mic.prepare())) return;
    mic.start();
    startedAt.current = performance.now();
    setPhase("record");
  };

  const finish = useCallback(async () => {
    setPhase("saving");
    const blob = await mic.stop();
    if (blob) {
      const form = new FormData();
      form.set("duration", String(Math.round((performance.now() - startedAt.current) / 100) / 10));
      form.set("audio", blob, "retell.webm");
      await fetch(`/api/episodes/${ep.id}/retell`, { method: "POST", body: form });
    }
    await load();
    setPhase("done");
  }, [mic, ep.id, load]);

  const left = useCountdown(SECONDS, phase === "record" && !paused, finish, phase);
  const latest = retells[0] ?? null;

  return (
    <div className="max-w-3xl space-y-10">
      <div className="space-y-2">
        <p className="text-lg">Retell the episode in one minute, as if to a friend who didn&apos;t hear it.</p>
        <p className="text-sm text-muted">
          Optional first: play it once more without the text. If you understand almost everything now, the words did their job.
        </p>
      </div>

      {!!targets.length && (
        <div className="space-y-2">
          <p className="text-sm text-muted">Try to use</p>
          <ul className="flex flex-wrap gap-2">
            {targets.map((t) => (
              <li key={t} className="rounded-full bg-listen-soft px-3 py-1 text-sm text-listen">{t}</li>
            ))}
          </ul>
        </div>
      )}

      {phase === "record" ? (
        <div className="flex flex-col items-center gap-6">
          <CountdownRing left={left} total={SECONDS} tone="rec" label={fmtClock(left)} />
          <MicLevel level={mic.level} />
          <button className="btn-primary" onClick={() => void finish()}>Done</button>
        </div>
      ) : phase === "saving" ? (
        <p className="animate-pulse text-muted">Saving…</p>
      ) : (
        <div className="flex items-center gap-6">
          <button className="btn-primary px-8 py-3 text-base" onClick={() => void start()}>
            {latest ? "Retell again" : "Start · 1 min"}
          </button>
          {mic.error && <span className="text-sm text-bad">Microphone: {mic.error}</span>}
        </div>
      )}

      {latest && <RetellResult retell={latest} job={job} targets={targets} previous={retells[1] ?? null} />}
    </div>
  );
}

function RetellResult({ retell, job, targets, previous }: { retell: Retell; job: WhisperJob | null; targets: string[]; previous: Retell | null }) {
  const used = useMemo(
    () => targets.filter((t) => retell.text && termRegex(t)?.test(retell.text)),
    [targets, retell.text],
  );
  if (retell.status === "pending")
    return <p className="animate-pulse text-muted">Transcribing your retelling… {Math.round((job?.progress ?? 0) * 100)}%</p>;
  if (retell.status === "error") return <p className="text-sm text-bad">Transcription failed: {retell.error}</p>;
  return (
    <section className="enter space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted">What you said</p>
        <p className="leading-relaxed text-foreground/90">{retell.text || "(nothing transcribed)"}</p>
      </div>
      {!!targets.length && (
        <p className="text-sm">
          New words used: <span className={used.length ? "text-ok" : "text-muted"}>{used.length} of {targets.length}</span>
          {!!used.length && <span className="text-muted"> · {used.join(", ")}</span>}
        </p>
      )}
      <StatsTable columns={[...(previous?.stats ? [{ label: "Before", stats: previous.stats }] : []), { label: previous?.stats ? "Now" : "Retell", stats: retell.stats }]} />
    </section>
  );
}
