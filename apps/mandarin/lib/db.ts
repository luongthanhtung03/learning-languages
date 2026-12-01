import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export const DATA_DIR = process.env.APP_DATA_DIR ?? path.join(process.cwd(), "data");
export const NATIVE_DIR = path.join(DATA_DIR, "audio-cmn", "64k");
export const RECORDINGS_DIR = path.join(DATA_DIR, "recordings");
export const BOOKS_DIR = path.join(DATA_DIR, "books"); // lesson audio: data/books/<lesson id>/<file> (copyrighted: never committed)

const globalForDb = globalThis as unknown as { __db?: DatabaseSync };

export function db(): DatabaseSync {
  if (globalForDb.__db) return globalForDb.__db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const d = new DatabaseSync(path.join(DATA_DIR, "app.db"));
  d.exec(`
    PRAGMA journal_mode = WAL;
    -- one recording of you saying a drill; shape = your tone line (semitones, 40 points)
    CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, drill_id TEXT NOT NULL, group_id TEXT NOT NULL,
      file TEXT NOT NULL, median_hz REAL, shape TEXT, rating TEXT, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS attempts_drill ON attempts(drill_id);
    -- ear quiz: which tone you heard
    CREATE TABLE IF NOT EXISTS quiz_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, syllable TEXT NOT NULL, tone INTEGER NOT NULL,
      answer INTEGER NOT NULL, at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS quiz_at ON quiz_answers(at);
    -- today's plan: settings (start date), items ticked off per day, tired days, passed lessons
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS day_done (day TEXT NOT NULL, item_key TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (day, item_key));
    CREATE TABLE IF NOT EXISTS tired_days (day TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS lesson_progress (lesson_id TEXT PRIMARY KEY, passed_at TEXT NOT NULL);
    -- ticks inside a lesson: session steps ("s1:listen-3x") and exit checks ("exit:handwrite")
    -- seconds you actually studied, per local day (see components/study-clock.ts)
    CREATE TABLE IF NOT EXISTS study_time (day TEXT PRIMARY KEY, seconds INTEGER NOT NULL);
    -- a lesson's dialogue audio (scripts/import-lesson.ts)
    CREATE TABLE IF NOT EXISTS lesson_audio (
      lesson_id TEXT PRIMARY KEY, file TEXT NOT NULL, original TEXT NOT NULL, duration REAL NOT NULL, imported_at TEXT NOT NULL
    );
    -- the dialogue cut into sentences (scripts/split-lesson.ts); text is yours to fix, whisper_text is what Whisper heard
    CREATE TABLE IF NOT EXISTS lesson_sentences (
      lesson_id TEXT NOT NULL, idx INTEGER NOT NULL, start REAL NOT NULL, end REAL NOT NULL,
      text TEXT NOT NULL, whisper_text TEXT NOT NULL, PRIMARY KEY (lesson_id, idx)
    );
    -- your notes inside a lesson, e.g. "s1" = what you noticed in blind listening
    CREATE TABLE IF NOT EXISTS lesson_notes (lesson_id TEXT NOT NULL, note_key TEXT NOT NULL, text TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (lesson_id, note_key));
    -- S4: your recording of one sentence (stage E) and the single worst thing you noticed
    CREATE TABLE IF NOT EXISTS shadow_recordings (
      id INTEGER PRIMARY KEY AUTOINCREMENT, lesson_id TEXT NOT NULL, idx INTEGER NOT NULL,
      file TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS shadow_lesson ON shadow_recordings(lesson_id, idx);
    CREATE TABLE IF NOT EXISTS lesson_checks (lesson_id TEXT NOT NULL, check_key TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (lesson_id, check_key));
  `);
  globalForDb.__db = d;
  return d;
}

export const now = () => new Date().toISOString();

export type Rating = "good" | "again";
export type Attempt = {
  id: number;
  drill_id: string;
  group_id: string;
  file: string;
  median_hz: number | null;
  shape: number[] | null;
  rating: Rating | null;
  created_at: string;
};
type AttemptRow = Omit<Attempt, "shape"> & { shape: string | null };

const toAttempt = (r: AttemptRow): Attempt => ({ ...r, shape: r.shape ? (JSON.parse(r.shape) as number[]) : null });

export function createAttempt(a: { drillId: string; groupId: string; file: string; medianHz: number | null; shape: number[] | null }) {
  const res = db()
    .prepare("INSERT INTO attempts (drill_id, group_id, file, median_hz, shape, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(a.drillId, a.groupId, a.file, a.medianHz, a.shape ? JSON.stringify(a.shape) : null, now());
  return getAttempt(Number(res.lastInsertRowid))!;
}

export function getAttempt(id: number): Attempt | null {
  const r = db().prepare("SELECT * FROM attempts WHERE id = ?").get(id) as AttemptRow | undefined;
  return r ? toAttempt(r) : null;
}

export function rateAttempt(id: number, rating: Rating) {
  db().prepare("UPDATE attempts SET rating = ? WHERE id = ?").run(rating, id);
}

export function recentAttempts(limit = 30, drillId?: string): Attempt[] {
  const rows = drillId
    ? db().prepare("SELECT * FROM attempts WHERE drill_id = ? ORDER BY id DESC LIMIT ?").all(drillId, limit)
    : db().prepare("SELECT * FROM attempts ORDER BY id DESC LIMIT ?").all(limit);
  return (rows as unknown as AttemptRow[]).map(toAttempt);
}

/** Drill groups that mix high and low tones evenly. */
const BALANCED_GROUPS = ["four-tones", "tone-pairs"];

/**
 * Your normal voice: the median pitch of your last 40 recordings from tone-balanced groups.
 * Other groups are mostly one tone (z/zh/j is all T1, which is high) and would pull "normal" up or down,
 * making correct tones look wrong on the chart. null until there are 5 such recordings.
 */
export function yourVoiceHz(): number | null {
  const rows = db()
    .prepare(
      `SELECT median_hz FROM attempts WHERE median_hz IS NOT NULL AND group_id IN (${BALANCED_GROUPS.map(() => "?").join(", ")})
       ORDER BY id DESC LIMIT 40`,
    )
    .all(...BALANCED_GROUPS) as { median_hz: number }[];
  if (rows.length < 5) return null;
  const s = rows.map((r) => r.median_hz).sort((a, b) => a - b);
  return s[s.length >> 1];
}

export type GroupStats = { group_id: string; attempts: number; good: number; rated: number; last: string | null };
export function groupStats(): GroupStats[] {
  return db()
    .prepare(
      `SELECT group_id, COUNT(*) AS attempts, COALESCE(SUM(rating = 'good'), 0) AS good, SUM(rating IS NOT NULL) AS rated, MAX(created_at) AS last
       FROM attempts GROUP BY group_id`,
    )
    .all() as unknown as GroupStats[];
}

export function saveQuizAnswer(syllable: string, tone: number, answer: number) {
  db().prepare("INSERT INTO quiz_answers (syllable, tone, answer, at) VALUES (?, ?, ?, ?)").run(syllable, tone, answer, now());
}

export type ToneScore = { tone: number; right: number; total: number };
export type QuizDay = { day: string; right: number; total: number };
export function quizStats(): { allTime: ToneScore[]; last100: ToneScore[]; days: QuizDay[] } {
  const d = db();
  const byTone = (where: string) =>
    d
      .prepare(`SELECT tone, SUM(answer = tone) AS right, COUNT(*) AS total FROM (SELECT * FROM quiz_answers ${where}) GROUP BY tone ORDER BY tone`)
      .all() as unknown as ToneScore[];
  return {
    allTime: byTone(""),
    last100: byTone("ORDER BY id DESC LIMIT 100"),
    // days in local time, so a late-evening session counts for that day
    days: d
      .prepare(
        `SELECT date(at, 'localtime') AS day, SUM(answer = tone) AS right, COUNT(*) AS total
         FROM quiz_answers GROUP BY day ORDER BY day DESC LIMIT 30`,
      )
      .all() as unknown as QuizDay[],
  };
}
