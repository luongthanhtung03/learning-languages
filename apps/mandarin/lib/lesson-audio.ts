// A lesson's dialogue audio. Written by scripts/import-lesson.ts (outside the app), read by the app.
// Relative imports only: the import script runs this file with plain Node.
import fs from "node:fs";
import path from "node:path";
import { BOOKS_DIR, RECORDINGS_DIR, db } from "./db.ts";
import type { LessonAudio, Sentence, Shadow } from "./lesson-cycle.ts";

export const SHADOW_DIR = path.join(RECORDINGS_DIR, "shadow");

export const AUDIO_TYPES: Record<string, string> = { ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".ogg": "audio/ogg", ".aac": "audio/aac" };

export function lessonAudio(lessonId: string): LessonAudio | null {
  const r = db().prepare("SELECT file, original, duration, imported_at FROM lesson_audio WHERE lesson_id = ?").get(lessonId) as
    | { file: string; original: string; duration: number; imported_at: string }
    | undefined;
  return r ? { file: r.file, original: r.original, duration: r.duration, importedAt: r.imported_at } : null;
}

/** Where a lesson's audio file lives: data/books/<lesson id>/<file>. basename() so a stored name can never point elsewhere. */
export const lessonAudioPath = (lessonId: string, file: string) => path.join(BOOKS_DIR, path.basename(lessonId), path.basename(file));

export function saveLessonAudio(lessonId: string, a: { file: string; original: string; duration: number }) {
  db()
    .prepare(
      `INSERT INTO lesson_audio (lesson_id, file, original, duration, imported_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(lesson_id) DO UPDATE SET file = excluded.file, original = excluded.original, duration = excluded.duration, imported_at = excluded.imported_at`,
    )
    .run(lessonId, a.file, a.original, a.duration, new Date().toISOString());
}

export function lessonSentences(lessonId: string): Sentence[] {
  const rows = db().prepare("SELECT idx, start, end, text, whisper_text FROM lesson_sentences WHERE lesson_id = ? ORDER BY idx").all(lessonId) as {
    idx: number;
    start: number;
    end: number;
    text: string;
    whisper_text: string;
  }[];
  return rows.map((r) => ({ idx: r.idx, start: r.start, end: r.end, text: r.text, whisperText: r.whisper_text }));
}

/**
 * Recordings are stored by sentence number. After a new split or a new audio file, number 3 can be another
 * sentence, so the old recordings (rows and files) go with the old sentences. Returns how many were removed.
 */
export function dropShadows(lessonId: string): number {
  const rows = db().prepare("SELECT file FROM shadow_recordings WHERE lesson_id = ?").all(lessonId) as { file: string }[];
  db().prepare("DELETE FROM shadow_recordings WHERE lesson_id = ?").run(lessonId);
  for (const r of rows) fs.rmSync(path.join(SHADOW_DIR, path.basename(r.file)), { force: true });
  return rows.length;
}

/** Replace all sentences of a lesson (a new split). Old recordings are removed: they belonged to the old sentences. */
export function saveSentences(lessonId: string, sentences: { start: number; end: number; text: string }[]): number {
  const d = db();
  const dropped = dropShadows(lessonId);
  d.exec("BEGIN");
  try {
    d.prepare("DELETE FROM lesson_sentences WHERE lesson_id = ?").run(lessonId);
    const insert = d.prepare("INSERT INTO lesson_sentences (lesson_id, idx, start, end, text, whisper_text) VALUES (?, ?, ?, ?, ?, ?)");
    sentences.forEach((s, i) => insert.run(lessonId, i, s.start, s.end, s.text, s.text));
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
  return dropped;
}

/** New audio: the old sentences' times no longer fit it, so they (and their recordings) go. Split again after. */
export function clearSentences(lessonId: string): { sentences: number; recordings: number } {
  const recordings = dropShadows(lessonId);
  const res = db().prepare("DELETE FROM lesson_sentences WHERE lesson_id = ?").run(lessonId);
  return { sentences: Number(res.changes), recordings };
}

/** Fix one sentence's text (the book is the truth). An empty text goes back to what Whisper heard. */
export function setSentenceText(lessonId: string, idx: number, text: string) {
  const t = text.trim().slice(0, 500);
  const res = db()
    .prepare("UPDATE lesson_sentences SET text = CASE WHEN ? = '' THEN whisper_text ELSE ? END WHERE lesson_id = ? AND idx = ?")
    .run(t, t, lessonId, idx);
  if (!res.changes) throw new Error("No such sentence");
}

// ---------- S4 shadowing recordings ----------

export function saveShadow(lessonId: string, idx: number, file: string): number {
  const res = db()
    .prepare("INSERT INTO shadow_recordings (lesson_id, idx, file, created_at) VALUES (?, ?, ?, ?)")
    .run(lessonId, idx, file, new Date().toISOString());
  return Number(res.lastInsertRowid);
}

export function getShadow(id: number): { id: number; lessonId: string; idx: number; file: string } | null {
  const r = db().prepare("SELECT id, lesson_id, idx, file FROM shadow_recordings WHERE id = ?").get(id) as
    | { id: number; lesson_id: string; idx: number; file: string }
    | undefined;
  return r ? { id: r.id, lessonId: r.lesson_id, idx: r.idx, file: r.file } : null;
}

export function setShadowNote(id: number, note: string) {
  const res = db().prepare("UPDATE shadow_recordings SET note = ? WHERE id = ?").run(note.trim().slice(0, 500), id);
  if (!res.changes) throw new Error("No such recording");
}

/** The latest recording of each sentence, with how many takes you made. */
export function lessonShadows(lessonId: string): Shadow[] {
  const rows = db()
    .prepare(
      `SELECT r.id, r.idx, r.note, r.created_at, c.takes FROM shadow_recordings r
       JOIN (SELECT idx, MAX(id) AS last, COUNT(*) AS takes FROM shadow_recordings WHERE lesson_id = ? GROUP BY idx) c ON r.id = c.last
       ORDER BY r.idx`,
    )
    .all(lessonId) as { id: number; idx: number; note: string; created_at: string; takes: number }[];
  return rows.map((r) => ({ id: r.id, idx: r.idx, note: r.note, createdAt: r.created_at, takes: r.takes }));
}
