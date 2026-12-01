"use client";

import { useState } from "react";
import type { Sentence } from "@/lib/lesson-cycle";
import { useSegmentPlayer } from "./useSegmentPlayer";

/** The lesson's sentences: play each one alone, and fix the text Whisper got wrong (the book is the truth). */
export function SentenceList({ lessonId, sentences, onFix }: { lessonId: string; sentences: Sentence[]; onFix: (idx: number, text: string) => Promise<void> }) {
  const { play, stop, playing } = useSegmentPlayer(`/api/lessons/${encodeURIComponent(lessonId)}/audio`);
  const [editing, setEditing] = useState<number | null>(null);

  return (
    <ol className="space-y-1">
      {sentences.map((s) => (
        <li key={s.idx} className="-mx-3 flex items-start gap-3 rounded-xl px-3 py-2 transition hover:bg-surface-2">
          <button
            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs transition ${playing === s.idx ? "bg-accent text-background" : "bg-surface-2 text-muted hover:text-foreground"}`}
            onClick={() => (playing === s.idx ? stop() : void play(s.idx, s.start, s.end))}
            aria-label={playing === s.idx ? "Stop" : `Play sentence ${s.idx + 1}`}
          >
            {playing === s.idx ? "■" : "▶"}
          </button>
          {editing === s.idx ? (
            <input
              autoFocus
              defaultValue={s.text}
              className="input flex-1 py-1 text-lg"
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setEditing(null);
              }}
              onBlur={(e) => {
                const text = e.target.value;
                setEditing(null);
                if (text.trim() !== s.text) void onFix(s.idx, text);
              }}
            />
          ) : (
            <button className="flex-1 text-left text-lg leading-snug" onClick={() => setEditing(s.idx)} title="Click to fix the text">
              {s.text}
              {s.text !== s.whisperText && <span className="ml-2 align-middle text-xs text-ok">fixed</span>}
            </button>
          )}
          <span className="mt-1 shrink-0 font-mono text-xs tabular-nums text-muted">{s.start.toFixed(1)}s</span>
        </li>
      ))}
    </ol>
  );
}
