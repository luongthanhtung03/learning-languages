"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, pct } from "@/lib/client";
import { nativeUrl } from "@/lib/drills";
import { marked } from "@/lib/pinyin";
import { useFocus } from "./focus-context";
import { useStudyClock } from "./study-clock";

const ROUND = 20; // 5 per tone, shuffled
const TONES = [1, 2, 3, 4] as const;
const TONE_HINT = ["", "high, flat", "rises", "low, dips", "falls"];

type Answer = { syllable: string; tone: number; answer: number };

function pickRound(all: string[]): string[] {
  const byTone = TONES.map((t) => all.filter((s) => s.endsWith(String(t))));
  const picked = byTone.flatMap((list) => {
    const copy = [...list];
    return Array.from({ length: ROUND / 4 }, () => copy.splice(Math.floor(Math.random() * copy.length), 1)[0]).filter(Boolean);
  });
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked;
}

const audioFor = (syllable: string) => nativeUrl(`syllabs/cmn-${syllable}.mp3`);

export function Quiz() {
  const [all, setAll] = useState<string[] | null>(null);
  const [round, setRound] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [error, setError] = useState<string | null>(null); // the syllable list didn't load: nothing to show
  const [saveError, setSaveError] = useState<string | null>(null); // one answer wasn't saved: keep going
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { paused } = useFocus();
  useStudyClock();

  useEffect(() => {
    api<{ syllables: string[] }>("/api/quiz").then(
      (r) => {
        setAll(r.syllables);
        setRound(pickRound(r.syllables));
      },
      (e: Error) => setError(e.message),
    );
  }, []);

  const current = round[at];
  const answered = answers.length > at;
  const done = round.length > 0 && at >= round.length;

  const play = useCallback((syllable: string | undefined) => {
    if (!syllable) return;
    audioRef.current?.pause();
    const a = new Audio(audioFor(syllable));
    audioRef.current = a;
    a.play().catch(() => {}); // the very first play may need a click (browser autoplay rule)
  }, []);

  // play each new question by itself
  useEffect(() => {
    if (current) play(current);
  }, [current, play]);

  const answer = useCallback(
    (t: number) => {
      if (!current || answered) return;
      const tone = Number(current.slice(-1));
      setAnswers((a) => [...a, { syllable: current, tone, answer: t }]);
      api("/api/quiz", { method: "POST", json: { syllable: current, answer: t } }).then(
        () => setSaveError(null),
        (e: Error) => setSaveError(`Answer not saved: ${e.message}`),
      );
    },
    [current, answered],
  );

  const next = useCallback(() => {
    if (answered) setAt((i) => i + 1);
  }, [answered]);

  const restart = useCallback(() => {
    if (!all) return;
    setRound(pickRound(all));
    setAnswers([]);
    setAt(0);
  }, [all]);

  // keyboard: 1–4 answer · R replay · Enter/Space next
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || e.metaKey || e.ctrlKey) return;
      if (["1", "2", "3", "4"].includes(e.key)) answer(Number(e.key));
      else if (e.key.toLowerCase() === "r") play(current);
      else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (done) restart();
        else next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, answer, play, current, next, done, restart]);

  if (error) return <p className="text-sm text-bad">{error}</p>;
  if (!all) return <p className="text-sm text-muted">Loading…</p>;
  if (!all.length) return <p className="text-sm text-bad">No syllable audio found. Download audio-cmn into data/ first (see README).</p>;

  const right = answers.filter((a) => a.answer === a.tone).length;

  if (done) {
    return (
      <div className="enter">
        <h1 className="text-xl font-medium tracking-tight">Ear quiz: done</h1>
        <p className="mt-4 text-4xl font-medium">
          {right} / {answers.length} <span className="text-lg text-muted">({pct(right / answers.length)})</span>
        </p>
        <p className={`mt-2 text-sm ${right / answers.length >= 0.9 ? "text-ok" : "text-muted"}`}>
          {right / answers.length >= 0.9 ? "Phase 0 target reached (9 out of 10)." : "Phase 0 target: 9 out of 10."}
        </p>
        <table className="mt-6 text-sm">
          <tbody>
            {TONES.map((t) => {
              const mine = answers.filter((a) => a.tone === t);
              const ok = mine.filter((a) => a.answer === t).length;
              const confused = mine.filter((a) => a.answer !== t).map((a) => `T${a.answer}`);
              return (
                <tr key={t}>
                  <td className="py-1 pr-6 text-muted">Tone {t}</td>
                  <td className="py-1 pr-6">
                    {ok} / {mine.length}
                  </td>
                  <td className="py-1 text-muted">{confused.length ? `heard as ${confused.join(", ")}` : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="mt-6 flex flex-wrap gap-1.5">
          {answers
            .filter((a) => a.answer !== a.tone)
            .map((a, i) => (
              <button key={i} className="btn bg-surface-2" onClick={() => play(a.syllable)}>
                ▶ {marked(a.syllable)}
              </button>
            ))}
        </div>
        <button className="btn-primary mt-8" onClick={restart}>
          New round <span className="kbd">Enter</span>
        </button>
      </div>
    );
  }

  const last = answered ? answers[at] : null;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h1 className="text-xl font-medium tracking-tight">Ear quiz</h1>
        <span className="text-sm text-muted">
          {at + 1} / {round.length} · {right} right
        </span>
      </div>
      <p className="mt-1.5 text-sm text-muted">Listen, then pick the tone. Don&apos;t look at the screen while it plays.</p>

      <section className="card mt-6 p-8 text-center">
        <button className="btn mx-auto text-base" onClick={() => play(current)}>
          ▶ Play again <span className="kbd">R</span>
        </button>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TONES.map((t) => {
            const state = !last ? "" : t === last.tone ? "bg-ok-soft text-ok" : t === last.answer ? "bg-bad-soft text-bad" : "opacity-40";
            return (
              <button key={t} onClick={() => answer(t)} disabled={answered} className={`rounded-2xl bg-surface-2 px-4 py-5 transition hover:bg-accent-soft disabled:pointer-events-none ${state}`}>
                <div className="text-2xl font-medium">{t}</div>
                <div className="mt-1 text-xs text-muted">{TONE_HINT[t]}</div>
              </button>
            );
          })}
        </div>
        <div className="mt-6 min-h-10">
          {last && (
            <div className="fade flex flex-wrap items-center justify-center gap-3">
              <span className={last.answer === last.tone ? "text-ok" : "text-bad"}>
                {last.answer === last.tone ? "Right" : `It was tone ${last.tone}`}: <span className="text-foreground">{marked(last.syllable)}</span>
              </span>
              <button className="btn-primary" onClick={next}>
                Next <span className="kbd">Enter</span>
              </button>
            </div>
          )}
        </div>
      </section>
      {saveError && <p className="mt-4 text-sm text-bad">{saveError}</p>}
      <p className="mt-4 text-xs text-muted">
        Keys: <span className="kbd">1</span>–<span className="kbd">4</span> answer · <span className="kbd">R</span> replay · <span className="kbd">Enter</span> next
      </p>
    </div>
  );
}
