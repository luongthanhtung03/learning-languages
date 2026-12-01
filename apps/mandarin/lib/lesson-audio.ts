// A lesson's dialogue audio. Written by scripts/import-lesson.ts (outside the app), read by the app.
// Relative imports only: the import script runs this file with plain Node.
import path from "node:path";
import { BOOKS_DIR, db } from "./db.ts";
import type { LessonAudio, Sentence } from "./lesson-cycle.ts";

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

/** Replace all sentences of a lesson (a new split). */
export function saveSentences(lessonId: string, sentences: { start: number; end: number; text: string }[]) {
  const d = db();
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
}

/** Fix one sentence's text (the book is the truth). An empty text goes back to what Whisper heard. */
export function setSentenceText(lessonId: string, idx: number, text: string) {
  const t = text.trim().slice(0, 500);
  const res = db()
    .prepare("UPDATE lesson_sentences SET text = CASE WHEN ? = '' THEN whisper_text ELSE ? END WHERE lesson_id = ? AND idx = ?")
    .run(t, t, lessonId, idx);
  if (!res.changes) throw new Error("No such sentence");
}
