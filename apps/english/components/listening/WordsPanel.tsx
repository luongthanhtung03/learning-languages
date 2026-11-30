"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import type { EpisodeDetail, UnknownWord } from "@/lib/types";
import { usePlayer } from "../player";

type Sense = { pos: string; definition: string; example: string | null };
type Selection = { sentence: number; start: number; end: number };

/** Below this share of unknown words, listening feels comfortable (lexical coverage research puts it around 95–98% known). */
export const COMFORT_UNKNOWN = 0.03;

const norm = (w: string) => w.toLowerCase().replace(/[’‘]/g, "'").replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
const tokensOf = (text: string) => text.split(/\s+/).filter(Boolean);

/** Count the words in a transcript, for the unknown-word share. */
export function wordCount(ep: EpisodeDetail) {
  return ep.sentences.reduce((n, s) => n + tokensOf(s.text).length, 0);
}

/**
 * Second listen, with the text: tap every word or phrase you didn't fully know.
 * Your own gaps, in the sentence you heard them, become flashcards at the end of the episode.
 */
export function WordsPanel({ ep }: { ep: EpisodeDetail }) {
  const p = usePlayer();
  const [words, setWords] = useState<UnknownWord[]>([]);
  const [anchor, setAnchor] = useState<{ sentence: number; token: number } | null>(null);
  const [sel, setSel] = useState<Selection | null>(null);

  useEffect(() => {
    api<{ words: UnknownWord[] }>(`/api/episodes/${ep.id}/words`).then((r) => setWords(r.words));
  }, [ep.id]);

  const total = useMemo(() => wordCount(ep), [ep]);
  const share = total ? words.length / total : 0;

  // which tokens of each sentence belong to a saved term
  const marked = useMemo(() => {
    const m = new Map<number, Set<number>>();
    for (const w of words) {
      const s = ep.sentences.find((x) => x.idx === w.sentence_idx);
      if (!s) continue;
      const toks = tokensOf(s.text).map(norm);
      const want = tokensOf(w.term).map(norm);
      for (let i = 0; i + want.length <= toks.length; i++) {
        if (want.every((t, j) => toks[i + j] === t)) {
          const set = m.get(s.idx) ?? new Set<number>();
          for (let j = 0; j < want.length; j++) set.add(i + j);
          m.set(s.idx, set);
          break;
        }
      }
    }
    return m;
  }, [words, ep.sentences]);

  const tap = (sentence: number, token: number) => {
    if (anchor && anchor.sentence === sentence && anchor.token !== token) {
      // second tap in the same sentence: the phrase between the two words
      setSel({ sentence, start: Math.min(anchor.token, token), end: Math.max(anchor.token, token) });
      setAnchor(null);
      return;
    }
    setAnchor({ sentence, token });
    setSel({ sentence, start: token, end: token });
  };

  const save = async (term: string, definition: string) => {
    if (!sel) return;
    const r = await api<{ words: UnknownWord[] }>(`/api/episodes/${ep.id}/words`, { method: "POST", json: { sentenceIdx: sel.sentence, term, definition } });
    setWords(r.words);
    setSel(null);
    setAnchor(null);
  };

  const remove = async (w: UnknownWord) => {
    const r = await api<{ words: UnknownWord[] }>(`/api/episodes/${ep.id}/words`, { method: "DELETE", json: { sentenceIdx: w.sentence_idx, term: w.term } });
    setWords(r.words);
  };

  if (!ep.sentences.length) return <p className="py-10 text-center text-muted">The transcript is still being made. This step unlocks when it&apos;s ready.</p>;

  return (
    <div className="grid gap-12 md:grid-cols-[1fr_260px]">
      <div className="space-y-6">
        <div className="space-y-1">
          <p className="text-lg">Listen again with the text. Tap every word you didn&apos;t fully know.</p>
          <p className="text-sm text-muted">Tap two words in the same sentence to mark a phrase (like &quot;end up&quot;). Use ▶ to hear a sentence again.</p>
        </div>
        <div className="space-y-3 leading-relaxed">
          {ep.sentences.map((s) => {
            const toks = tokensOf(s.text);
            const saved = marked.get(s.idx);
            return (
              <div key={s.idx} className="space-y-3">
                <p className="flex gap-3">
                  <button className="btn h-7 shrink-0 px-2 py-0" onClick={() => void p.playSentence(s.idx)} title="Play this sentence" aria-label="Play this sentence">
                    ▶
                  </button>
                  <span>
                    {toks.map((t, i) => {
                      const picked = sel?.sentence === s.idx && i >= sel.start && i <= sel.end;
                      const known = saved?.has(i);
                      return (
                        <span key={i}>
                          <button
                            onClick={() => tap(s.idx, i)}
                            className={`-mx-px rounded px-px transition ${
                              picked ? "bg-accent text-background" : known ? "bg-listen-soft text-listen underline decoration-listen/50 underline-offset-4" : "hover:bg-surface-2"
                            }`}
                          >
                            {t}
                          </button>{" "}
                        </span>
                      );
                    })}
                  </span>
                </p>
                {sel?.sentence === s.idx && (
                  <MeaningPicker
                    key={`${sel.start}-${sel.end}`}
                    term={toks.slice(sel.start, sel.end + 1).join(" ").replace(/^[^\w']+|[^\w']+$/g, "")}
                    onSave={save}
                    onCancel={() => {
                      setSel(null);
                      setAnchor(null);
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <aside className="space-y-5 md:sticky md:top-20 md:self-start">
        <div>
          <p className="text-3xl font-light tabular-nums">{words.length}</p>
          <p className="text-sm text-muted">
            unknown · {(share * 100).toFixed(1)}% of {total} words
          </p>
          <p className={`mt-1 text-sm ${share <= COMFORT_UNKNOWN ? "text-ok" : "text-warn"}`}>
            {share <= COMFORT_UNKNOWN ? "Comfortable level for you" : `Above ${COMFORT_UNKNOWN * 100}%: these words are why it felt hard`}
          </p>
        </div>
        <ul className="space-y-2 text-sm">
          {words.map((w) => (
            <li key={w.id} className="group flex items-baseline gap-2">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{w.term}</span>
                {w.definition && <span className="block text-muted">{w.definition}</span>}
              </span>
              <button className="link opacity-0 transition group-hover:opacity-100" onClick={() => void remove(w)} title="Remove">
                ✕
              </button>
            </li>
          ))}
        </ul>
        {!!words.length && <p className="text-xs text-muted">They become flashcards when you finish the episode, with the sentence you heard them in.</p>}
      </aside>
    </div>
  );
}

function MeaningPicker({ term, onSave, onCancel }: { term: string; onSave: (term: string, definition: string) => Promise<void>; onCancel: () => void }) {
  const [senses, setSenses] = useState<Sense[] | null>(null);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    api<{ senses: Sense[] }>(`/api/define?term=${encodeURIComponent(term)}`).then(
      (r) => live && setSenses(r.senses),
      () => live && setSenses([]),
    );
    return () => {
      live = false;
    };
  }, [term]);

  const submit = async () => {
    setSaving(true);
    await onSave(term, text);
    setSaving(false);
  };

  return (
    <div className="card enter ml-10 space-y-3 p-4">
      <p className="font-medium">{term}</p>
      {senses === null ? (
        <p className="text-sm text-muted">Looking it up…</p>
      ) : senses.length ? (
        <ul className="space-y-1 text-sm">
          {senses.map((s, i) => (
            <li key={i}>
              <button className={`-mx-2 w-full rounded-lg px-2 py-1 text-left transition ${text === s.definition ? "bg-accent-soft" : "hover:bg-surface-2"}`} onClick={() => setText(s.definition)}>
                <span className="text-muted">{s.pos}</span> {s.definition}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No dictionary entry (common for phrases). Write the meaning in your own words.</p>
      )}
      <input className="input" placeholder="Meaning in this sentence (pick one above or write your own)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void submit()} />
      <div className="flex gap-4">
        <button className="btn-primary" onClick={() => void submit()} disabled={saving}>Save word</button>
        <button className="link" onClick={onCancel}>cancel</button>
      </div>
    </div>
  );
}
