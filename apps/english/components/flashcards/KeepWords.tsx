"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { EpisodeDetail, UnknownWord } from "@/lib/types";

const SUGGESTED = 4;

/** End of an episode: choose which words become flashcards — the ones you marked as unknown, plus the episode's own list (BBC). */
export function KeepWords({ ep, onFinish }: { ep: EpisodeDetail; onFinish: () => Promise<void> }) {
  const [marked, setMarked] = useState<UnknownWord[] | null>(null);
  const [keep, setKeep] = useState<Set<string> | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      api<{ words: UnknownWord[] }>(`/api/episodes/${ep.id}/words`),
      api<{ terms: string[] }>(`/api/cards?episode=${ep.id}`),
    ])
      .catch(() => [{ words: [] as UnknownWord[] }, { terms: [] as string[] }] as const)
      .then(([w, kept]) => {
      setMarked(w.words);
      if (kept.terms.length) return setKeep(new Set(kept.terms));
      // your own words first; the episode's list only tops it up to a short review
      const mine = w.words.map((x) => x.term);
      setKeep(new Set([...mine, ...ep.vocab.slice(0, Math.max(0, SUGGESTED - mine.length)).map((v) => v.term)]));
    });
  }, [ep.id, ep.vocab]);

  if (!marked || !keep) return null;
  const lower = new Set(marked.map((w) => w.term.toLowerCase()));
  const mineOnce = marked.filter((w, i) => marked.findIndex((x) => x.term.toLowerCase() === w.term.toLowerCase()) === i);
  const items = [
    ...mineOnce.map((w) => ({ term: w.term, definition: w.definition ?? "", mine: true })),
    ...ep.vocab.filter((v) => !lower.has(v.term.toLowerCase())).map((v) => ({ term: v.term, definition: v.definition, mine: false })),
  ];

  const toggle = (t: string) =>
    setKeep((k) => {
      const n = new Set(k);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });

  return (
    <div className="w-full space-y-6">
      <div>
        <h2 className="text-lg">Keep as flashcards</h2>
        <p className="mt-1 text-sm text-muted">
          Each card costs about a minute a day for the first weeks. Keep the words you want to be able to use; skip ones you already know.
        </p>
      </div>
      {!items.length && <p className="text-sm text-muted">No words to keep from this episode.</p>}
      <ul className="space-y-1">
        {items.map((v) => {
          const on = keep.has(v.term);
          return (
            <li key={v.term}>
              <button
                onClick={() => toggle(v.term)}
                className={`-mx-3 flex w-full items-baseline gap-4 rounded-xl px-3 py-2.5 text-left transition ${on ? "bg-surface" : "hover:bg-surface"}`}
                aria-pressed={on}
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 self-start rounded-full border transition ${on ? "border-accent bg-accent" : "border-line"}`} />
                <span className={`w-40 shrink-0 ${on ? "text-foreground" : "text-muted"}`}>{v.term}</span>
                <span className="min-w-0 flex-1 text-sm text-muted">{v.definition}</span>
                <span className={`shrink-0 text-xs ${v.mine ? "text-listen" : "text-muted"}`}>{v.mine ? "you marked" : "episode list"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button
        className="btn-primary"
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          if (keep.size) await api("/api/cards", { method: "POST", json: { episodeId: ep.id, terms: [...keep] } });
          await onFinish();
          setSaving(false);
        }}
      >
        Finish episode{keep.size ? ` · keep ${keep.size}` : ""}
      </button>
    </div>
  );
}
