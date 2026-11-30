import * as cheerio from "cheerio";
import { db, now } from "../db";
import type { EpisodeDetail, EpisodeSummary } from "../types";
import { SOURCES, type Source } from "./sources";

const TTL_MS = 12 * 60 * 60 * 1000;
const RETRY_MS = 30 * 60 * 1000;
const KEEP = 60; // newest episodes per source; older ones stay if you already started them
const UA = "Mozilla/5.0 (personal English practice app)";

const clean = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** Short stable id from the feed's guid, so re-fetching never duplicates an episode. */
function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function isoDate(pub: string) {
  const d = new Date(pub);
  return Number.isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
}

/** Parse one RSS feed into episode summaries. `path` holds the audio URL. */
async function readFeed(source: Source, url: string): Promise<EpisodeSummary[]> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${source.name} feed returned ${res.status}`);
  const $ = cheerio.load(await res.text(), { xml: true });
  const channelImage = $("channel > image > url").first().text() || $("channel > itunes\\:image").attr("href") || "";
  const out: EpisodeSummary[] = [];
  $("item").each((_, el) => {
    const item = $(el);
    const audio = item.find("enclosure").attr("url");
    if (!audio || !/audio|mpeg|mp3|m4a/i.test(`${item.find("enclosure").attr("type") ?? ""} ${audio}`)) return;
    const guid = item.find("guid").first().text() || audio;
    out.push({
      id: `${source.id}-${hash(guid)}`,
      path: audio.replace(/^http:\/\//, "https://"),
      title: clean(item.find("title").first().text()),
      date: isoDate(item.find("pubDate").first().text()),
      description: clean(item.find("itunes\\:summary").first().text() || item.find("description").first().text()).slice(0, 400),
      image: item.find("itunes\\:image").attr("href") ?? channelImage,
    });
  });
  return out;
}

function fetchedAt(source: Source) {
  const row = db().prepare("SELECT value FROM meta WHERE key = ?").get(`feed_fetched_at:${source.id}`) as { value: string } | undefined;
  return row?.value ?? null;
}

/** Fetch a source's feeds into the episodes table (at most twice a day unless forced). Network errors are swallowed. */
export async function refreshSource(source: Source, force = false) {
  if (!source.feeds.length) return;
  const last = fetchedAt(source);
  if (!force && last && Date.now() - Date.parse(last) < TTL_MS) return;
  const results = await Promise.allSettled(source.feeds.map((f) => readFeed(source, f)));
  const items = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const d = db();
  const stamp = (at = now()) => d.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)").run(`feed_fetched_at:${source.id}`, at);
  // offline or feed down: don't retry on every request, but try again in about half an hour
  if (!items.length) return void stamp(new Date(Date.now() - TTL_MS + RETRY_MS).toISOString());
  const newest = items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, KEEP);
  const stmt = d.prepare(
    `INSERT INTO episodes (id, path, title, date, description, image) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET path=excluded.path, title=excluded.title, date=excluded.date,
       description=excluded.description, image=excluded.image`,
  );
  d.exec("BEGIN");
  try {
    for (const e of newest) stmt.run(e.id, e.path, e.title, e.date, e.description, e.image);
    stamp();
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

export async function refreshFeeds(force = false) {
  await Promise.allSettled(SOURCES.map((s) => refreshSource(s, force)));
}

/** A feed episode before Whisper has written its transcript: no sentences yet. */
export function feedDetail(summary: EpisodeSummary): EpisodeDetail {
  return {
    ...summary,
    intro: summary.description,
    question: null,
    vocab: [],
    turns: [],
    sentences: [],
    answerTurns: [],
    mp3: summary.path,
    transcriptPdf: null,
    worksheetPdf: null,
  };
}
