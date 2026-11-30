import fs from "node:fs";
import path from "node:path";
import { db, markStarted, now } from "../db";
import { computeStats, type SpeechStats, type Word } from "../speaking/stats";
import { RECORDINGS_DIR } from "../speaking/transcribe";
import { enqueue, getJob, runPython } from "../whisper";

/** Retelling an episode aloud: the bridge from what you heard to what you can say. */
export type Retell = {
  id: number;
  episode_id: string;
  duration: number | null;
  file: string;
  status: "pending" | "done" | "error";
  error: string | null;
  text: string | null;
  stats: SpeechStats | null;
  created_at: string;
};

type Row = Omit<Retell, "stats"> & { stats: string | null; words: string | null };
const parse = (r: Row): Retell => ({ ...r, stats: r.stats ? (JSON.parse(r.stats) as SpeechStats) : null });

export function listRetells(episodeId: string): Retell[] {
  return (db().prepare("SELECT * FROM retells WHERE episode_id = ? ORDER BY id DESC").all(episodeId) as Row[]).map(parse);
}

export function getRetell(id: number): Retell | null {
  const r = db().prepare("SELECT * FROM retells WHERE id = ?").get(id) as Row | undefined;
  return r ? parse(r) : null;
}

export function saveRetellAudio(episodeId: string, audio: Buffer, mime: string, duration: number): Retell {
  markStarted(episodeId);
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
  const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
  const { lastInsertRowid } = db()
    .prepare("INSERT INTO retells (episode_id, duration, file, status, created_at) VALUES (?, ?, '', 'pending', ?)")
    .run(episodeId, duration, now());
  // named from the row id, never from the URL, so the file can't land outside the recordings folder
  const file = `retell-${Number(lastInsertRowid)}.${ext}`;
  fs.writeFileSync(path.join(RECORDINGS_DIR, file), audio);
  db().prepare("UPDATE retells SET file = ? WHERE id = ?").run(file, Number(lastInsertRowid));
  return getRetell(Number(lastInsertRowid))!;
}

const key = (id: number) => `retell:${id}`;
export const retellJob = (id: number) => getJob(key(id));

export function startRetellTranscription(id: number) {
  return enqueue(
    key(id),
    async (job) => {
      const r = getRetell(id);
      if (!r) throw new Error("Retell not found");
      const out = path.join(RECORDINGS_DIR, `${r.file}.transcript.json`);
      try {
        await runPython("transcribe.py", [path.join(RECORDINGS_DIR, r.file), out], job);
        const t = JSON.parse(fs.readFileSync(out, "utf-8")) as { words: Word[]; text: string };
        db()
          .prepare("UPDATE retells SET status = 'done', error = NULL, words = ?, text = ?, stats = ? WHERE id = ?")
          .run(JSON.stringify(t.words), t.text, JSON.stringify(computeStats(t.words)), id);
      } catch (e) {
        db().prepare("UPDATE retells SET status = 'error', error = ? WHERE id = ?").run((e as Error).message, id);
        throw e;
      }
    },
    { immediate: true },
  );
}
