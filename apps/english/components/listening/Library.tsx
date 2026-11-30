"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api, pct } from "@/lib/client";
import type { EpisodeRow } from "@/lib/db";
import { sourceIdOf, SOURCES } from "@/lib/listening/sources";
import { ListeningStats, type ListeningDash } from "./ListeningStats";

const PAGE = 30;
const STATUSES = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "in-progress", label: "Started" },
  { id: "done", label: "Done" },
];

export function Library() {
  const [episodes, setEpisodes] = useState<EpisodeRow[] | null>(null);
  const [dash, setDash] = useState<ListeningDash | null>(null);
  const [source, setSource] = useState<string | null>(null); // null = your current level
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [limit, setLimit] = useState(PAGE);
  const [refreshing, setRefreshing] = useState(false);

  const load = (refresh = false) =>
    api<{ episodes: EpisodeRow[]; warning: string | null }>(`/api/episodes${refresh ? "?refresh=1" : ""}`).then(
      (r) => {
        setEpisodes(r.episodes);
        setError(r.warning);
      },
      (e: Error) => setError(e.message),
    );

  useEffect(() => {
    api<{ episodes: EpisodeRow[]; warning: string | null }>("/api/episodes").then(
      (r) => (setEpisodes(r.episodes), setError(r.warning)),
      (e: Error) => setError(e.message),
    );
    api<ListeningDash>("/api/progress").then(setDash);
  }, []);

  const shown = source ?? dash?.ladder.source.id ?? null;
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (episodes ?? []).filter(
      (e) =>
        (!shown || sourceIdOf(e.id) === shown) &&
        (status === "all" || e.status === status) &&
        (!needle || e.title.toLowerCase().includes(needle) || e.description.toLowerCase().includes(needle) || e.date.startsWith(needle)),
    );
  }, [episodes, q, status, shown]);

  return (
    <main className="enter-stagger mx-auto w-full max-w-4xl space-y-14 px-6 py-12">
      <header className="space-y-8">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight">Listening</h1>
          <p className="mt-2 text-sm text-muted">
            {dash ? `Level ${dash.ladder.level} · ${dash.ladder.source.name}` : "…"} · one episode a day, harder step by step
          </p>
        </div>
        {dash && <ListeningStats dash={dash} onChange={(d) => (setDash(d), setSource(null))} />}
      </header>

      <section className="space-y-6">
        <div className="flex flex-wrap gap-2 text-sm">
          {SOURCES.map((s) => (
            <button
              key={s.id}
              onClick={() => (setSource(s.id), setLimit(PAGE))}
              className={`rounded-full px-3 py-1 transition ${shown === s.id ? "bg-listen text-background" : "bg-surface text-muted hover:text-foreground"}`}
            >
              {s.level} · {s.name}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <input
            className="input max-w-56 py-1.5 text-sm"
            placeholder="Search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setLimit(PAGE);
            }}
          />
          <div className="flex gap-4 text-sm">
            {STATUSES.map((s) => (
              <button
                key={s.id}
                className={`transition ${status === s.id ? "text-foreground" : "text-muted hover:text-foreground"}`}
                onClick={() => (setStatus(s.id), setLimit(PAGE))}
              >
                {s.label}
              </button>
            ))}
          </div>
          <button
            className="link ml-auto"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              await load(true);
              setRefreshing(false);
            }}
          >
            {refreshing ? "checking…" : "check for new"}
          </button>
        </div>
        {error && <p className="text-sm text-bad">Couldn&apos;t refresh: {error}</p>}
        {!episodes && !error && <p className="text-muted">Loading episodes…</p>}
        {episodes && !filtered.length && <p className="text-sm text-muted">No episodes here yet. Try &quot;check for new&quot; (it needs the internet).</p>}
        <ul>
          {filtered.slice(0, limit).map((e) => (
            <li key={e.id}>
              <Link href={`/listening/${e.id}`} className="group -mx-3 flex items-center gap-4 rounded-xl px-3 py-3 transition hover:bg-surface">
                {e.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.image} alt="" loading="lazy" className="h-10 w-14 shrink-0 rounded-md object-cover opacity-60 grayscale transition group-hover:opacity-100 group-hover:grayscale-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className={`truncate transition ${e.status === "done" ? "text-muted" : "text-foreground/90 group-hover:text-foreground"}`}>{e.title}</p>
                  <p className="text-xs text-muted">
                    {new Date(e.date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                </div>
                <StatusMark e={e} />
              </Link>
            </li>
          ))}
        </ul>
        {filtered.length > limit && (
          <button className="link" onClick={() => setLimit((l) => l + PAGE)}>more</button>
        )}
      </section>
    </main>
  );
}

function StatusMark({ e }: { e: EpisodeRow }) {
  if (e.status === "done")
    return <span className="shrink-0 text-xs tabular-nums text-accent">✓{e.first_listen_score !== null && ` ${pct(e.first_listen_score)}`}</span>;
  if (e.status === "in-progress") return <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" title="In progress" />;
  return null;
}
