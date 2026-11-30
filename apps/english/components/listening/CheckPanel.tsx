"use client";

import type { EpisodeProgress } from "@/lib/client";

const OPTIONS = [
  { value: 0.3, label: "Under half", hint: "I got the topic, not much more" },
  { value: 0.6, label: "About half", hint: "The main points, but I lost parts" },
  { value: 0.8, label: "Most of it", hint: "A few sentences slipped past" },
  { value: 0.95, label: "Almost all", hint: "Only a word here and there" },
];

/** Podcast episodes have no quiz: after the first blind listen, say honestly how much you understood. */
export function CheckPanel({ progress, post }: { progress: EpisodeProgress | null; post: (body: object) => Promise<void> }) {
  const saved = progress?.status?.first_listen_score ?? null;
  return (
    <div className="max-w-2xl space-y-6">
      <div className="space-y-1">
        <p className="text-lg">After the first listen, without the text: how much did you understand?</p>
        <p className="text-sm text-muted">Only your first answer counts. It&apos;s what tells you when to move up a level.</p>
      </div>
      <ul className="space-y-1">
        {OPTIONS.map((o) => {
          const on = saved !== null && Math.abs(saved - o.value) < 0.01;
          return (
            <li key={o.value}>
              <button
                disabled={saved !== null}
                onClick={() => void post({ type: "check", understood: o.value })}
                className={`-mx-3 flex w-full items-baseline gap-4 rounded-xl px-3 py-2.5 text-left transition ${on ? "bg-surface" : "hover:bg-surface"} disabled:cursor-default`}
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 self-start rounded-full border ${on ? "border-accent bg-accent" : "border-line"}`} />
                <span className={`w-28 shrink-0 ${on || saved === null ? "text-foreground" : "text-muted"}`}>{o.label}</span>
                <span className="text-sm text-muted">{o.hint}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
