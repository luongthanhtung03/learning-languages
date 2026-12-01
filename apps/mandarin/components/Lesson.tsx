"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { S1Player } from "./S1Player";
import { S4Shadow } from "./S4Shadow";
import { SentenceList } from "./SentenceList";
import { SessionTimer } from "./SessionTimer";
import { EXIT, type LessonDetail, REQUIRED_EXIT, SESSIONS, exitKey, lessonAudioUrl, stepKey } from "@/lib/lesson-cycle";

const EXIT_TAB = 7;

/** One lesson: S1–S6 checklists from the study plan, and the exit test that unlocks the next lesson. */
export function Lesson({ id, initialSession }: { id: string; initialSession?: number }) {
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [tab, setTab] = useState(initialSession && initialSession >= 1 && initialSession <= EXIT_TAB ? initialSession : 1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<LessonDetail>(`/api/lessons/${encodeURIComponent(id)}`).then(setLesson, (e: Error) => setError(e.message));
  }, [id]);

  const post = async (json: Record<string, unknown>) => {
    try {
      setLesson(await api<LessonDetail>(`/api/lessons/${encodeURIComponent(id)}`, { method: "POST", json }));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (!lesson) return error ? <p className="text-sm text-bad">{error}</p> : <p className="text-sm text-muted">Loading…</p>;

  const ticked = new Set(lesson.checks);
  const toggle = (key: string) => post({ action: "check", key, done: !ticked.has(key) });
  const session = SESSIONS.find((s) => s.no === tab);
  const canPass = REQUIRED_EXIT.every((k) => ticked.has(k));

  return (
    <div>
      <p className="text-sm text-muted">
        {lesson.book} · lesson {lesson.no}
        {lesson.status === "passed" && <span className="text-ok"> · passed</span>}
        {lesson.status === "current" && <span className="text-accent"> · current</span>}
      </p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">{lesson.title}</h1>

      {lesson.audio ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-muted">
          <span className="text-ok">Audio ✓</span>
          <span>
            {lesson.audio.original} · {Math.floor(lesson.audio.duration / 60)}:{String(Math.round(lesson.audio.duration % 60)).padStart(2, "0")}
          </span>
          <audio controls preload="metadata" src={lessonAudioUrl(id, lesson.audio)} className="h-8" />
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">
          No audio yet. Import it in the terminal: <code className="kbd">npm run import:lesson -- {id} &lt;file.mp3&gt;</code>
        </p>
      )}

      {lesson.audio && tab !== 4 && (
        // closed by default (and hidden during S4, where stage E and recording are text-free): S1 is blind listening ("book closed"), so the text shows only when you ask for it
        <details className="mt-4">
          <summary>
            {lesson.sentences.length ? `Show the text (${lesson.sentences.length} sentences) · not before S1 is done` : "Sentences"}
          </summary>
          <div className="mt-3">
            {lesson.sentences.length ? (
              <SentenceList src={lessonAudioUrl(id, lesson.audio)} sentences={lesson.sentences} onFix={(idx, text) => post({ action: "sentence", idx, text })} />
            ) : (
              <p className="text-sm text-muted">
                Not split yet. In the terminal: <code className="kbd">npm run split:lesson -- {id}</code>
              </p>
            )}
          </div>
        </details>
      )}

      <div className="mt-6 flex flex-wrap gap-1.5">
        {SESSIONS.map((s) => {
          const done = s.steps.filter((st) => ticked.has(stepKey(s.no, st.id))).length;
          return (
            <button
              key={s.no}
              onClick={() => setTab(s.no)}
              className={`rounded-full px-3 py-1.5 text-sm transition ${tab === s.no ? "bg-accent text-background" : "bg-surface-2 text-muted hover:text-foreground"}`}
              title={s.title}
            >
              S{s.no}
              {done === s.steps.length ? " ✓" : done ? ` ${done}/${s.steps.length}` : ""}
            </button>
          );
        })}
        <button
          onClick={() => setTab(EXIT_TAB)}
          className={`rounded-full px-3 py-1.5 text-sm transition ${tab === EXIT_TAB ? "bg-foreground text-background" : "bg-surface-2 text-muted hover:text-foreground"}`}
        >
          Exit test{lesson.status === "passed" ? " ✓" : ""}
        </button>
      </div>

      {error && <p className="mt-4 text-sm text-bad">{error}</p>}

      {session ? (
        <section className="card mt-6 p-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-medium">
              S{session.no} · {session.title}
            </h2>
            <SessionTimer key={session.no} minutes={session.minutes} storeKey={`${id}:s${session.no}`} big={false} />
          </div>
          <p className="mt-1 text-sm text-muted">{session.minutes} min, after 10 min of flashcards. Start the timer: book and notebook time counts as study time.</p>
          {session.note && <p className="mt-2 text-sm text-muted">{session.note}</p>}
          {session.no === 4 && lesson.audio && lesson.sentences.length === 0 && (
            <p className="mt-4 text-sm text-muted">
              Shadowing needs the sentences. In the terminal: <code className="kbd">npm run split:lesson -- {id}</code>
            </p>
          )}
          {session.no === 4 && lesson.sentences.length > 0 && (
            <S4Shadow
              lessonId={id}
              src={lessonAudioUrl(id, lesson.audio!)}
              sentences={lesson.sentences}
              shadows={lesson.shadows}
              checks={ticked}
              onTick={(key) => void post({ action: "check", key, done: true })}
              onRecorded={() => void api<LessonDetail>(`/api/lessons/${encodeURIComponent(id)}`).then(setLesson, () => {})}
            />
          )}
          {session.no === 1 && lesson.audio && (
            <S1Player
              lessonId={id}
              src={lessonAudioUrl(id, lesson.audio)}
              duration={lesson.audio.duration}
              checks={ticked}
              note={lesson.notes.s1 ?? ""}
              onTick={(key) => void post({ action: "check", key, done: true })}
              onNote={(text) => void post({ action: "note", key: "s1", text })}
            />
          )}
          <ul className="mt-4 space-y-1">
            {session.steps.map((st) => (
              <Check key={st.id} done={ticked.has(stepKey(session.no, st.id))} onToggle={() => toggle(stepKey(session.no, st.id))}>
                {st.text}
              </Check>
            ))}
          </ul>
          {!lesson.audio && <p className="mt-5 text-xs text-muted">Import this lesson&apos;s audio for the S1 player and S4 shadowing.</p>}
        </section>
      ) : (
        <section className="card mt-6 p-6">
          <h2 className="text-xl font-medium">Exit test</h2>
          <p className="mt-1 text-sm text-muted">{EXIT.note}</p>
          <ul className="mt-4 space-y-1">
            {EXIT.checks.map((c) => (
              <Check key={c.id} done={ticked.has(exitKey(c.id))} onToggle={() => toggle(exitKey(c.id))}>
                {c.text}
                <span className="mt-0.5 block text-xs text-muted">
                  {c.required ? "Required" : "Not required"} · if not: {c.fail}
                </span>
              </Check>
            ))}
          </ul>
          <div className="mt-6 flex items-center gap-4">
            {lesson.status === "passed" ? (
              <>
                <span className="text-ok">✓ Passed {lesson.passedAt && new Date(lesson.passedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                <button className="link" onClick={() => post({ action: "pass", passed: false })}>
                  undo
                </button>
              </>
            ) : (
              <>
                <button className="btn-primary" disabled={!canPass} onClick={() => post({ action: "pass", passed: true })}>
                  Pass this lesson
                </button>
                {!canPass && <span className="text-sm text-muted">Tick the required checks first.</span>}
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function Check({ done, onToggle, children }: { done: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <li>
      <button onClick={onToggle} className="-mx-3 flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-surface-2">
        <span
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] transition ${done ? "border-ok bg-ok text-background" : "border-line"}`}
          aria-hidden
        >
          {done && "✓"}
        </span>
        <span className={done ? "text-muted line-through decoration-muted/50" : ""}>{children}</span>
      </button>
    </li>
  );
}
