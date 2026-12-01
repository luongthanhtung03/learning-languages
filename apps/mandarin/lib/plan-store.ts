import { db, now } from "./db";
import { ALL_KEYS, type LessonDetail, type LessonSummary, NOTE_KEYS, REQUIRED_EXIT, SESSIONS, SESSION_KEYS, stepKey } from "./lesson-cycle";
import { type PlanLesson, type TodayPlan, buildPlan, localDay, unsetPlan } from "./plan";

import { lessonAudio, lessonSentences, lessonShadows } from "./lesson-audio";
import { BOOK, LESSONS, lessonById } from "./lesson-list";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function getSetting(key: string): string | null {
  const r = db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return r?.value ?? null;
}
function setSetting(key: string, value: string) {
  db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

/** Your Phase 0 start, or null until you pick one. Never guessed: only you know when you start. */
export function startDate(): string | null {
  return getSetting("start_date");
}

/** Must be a real date (no 2026-02-31) within a year of today: a half-typed year must never get saved. */
export function setStartDate(day: string) {
  const d = new Date(`${day}T00:00:00`);
  if (!DAY.test(day) || Number.isNaN(d.getTime()) || localDay(d) !== day) throw new Error("Bad date");
  if (Math.abs(d.getTime() - Date.now()) > 366 * 86_400_000) throw new Error("Pick a start date within a year of today");
  setSetting("start_date", day);
}

export function passedLessons(): Map<string, string> {
  const rows = db().prepare("SELECT lesson_id, passed_at FROM lesson_progress").all() as { lesson_id: string; passed_at: string }[];
  return new Map(rows.map((r) => [r.lesson_id, r.passed_at]));
}

function lessonChecks(id: string): string[] {
  return (db().prepare("SELECT check_key FROM lesson_checks WHERE lesson_id = ?").all(id) as { check_key: string }[]).map((r) => r.check_key);
}

/** Pass a lesson (only when every required exit check is ticked), or undo it. */
export function setLessonPassed(id: string, passed: boolean) {
  if (!lessonById(id)) throw new Error("Unknown lesson");
  if (passed) {
    const ticked = new Set(lessonChecks(id));
    const missing = REQUIRED_EXIT.filter((k) => !ticked.has(k));
    if (missing.length) throw new Error("Tick the required exit checks first");
    db().prepare("INSERT OR IGNORE INTO lesson_progress (lesson_id, passed_at) VALUES (?, ?)").run(id, now());
  } else db().prepare("DELETE FROM lesson_progress WHERE lesson_id = ?").run(id);
}

export function setLessonCheck(id: string, key: string, done: boolean) {
  if (!lessonById(id)) throw new Error("Unknown lesson");
  if (!ALL_KEYS.has(key)) throw new Error("Unknown step");
  if (done) db().prepare("INSERT OR IGNORE INTO lesson_checks (lesson_id, check_key, at) VALUES (?, ?, ?)").run(id, key, now());
  else db().prepare("DELETE FROM lesson_checks WHERE lesson_id = ? AND check_key = ?").run(id, key);
}

/** Every lesson with its status: passed, current (the first not passed), or later. */
export function lessonList(): LessonSummary[] {
  const passed = passedLessons();
  const currentId = LESSONS.find((l) => !passed.has(l.id))?.id;
  const counts = new Map(
    (db().prepare(`SELECT lesson_id, COUNT(*) AS n FROM lesson_checks WHERE check_key LIKE 's%' GROUP BY lesson_id`).all() as { lesson_id: string; n: number }[]).map(
      (r) => [r.lesson_id, r.n],
    ),
  );
  return LESSONS.map((l) => ({
    id: l.id,
    title: l.title,
    status: passed.has(l.id) ? "passed" : l.id === currentId ? "current" : "later",
    passedAt: passed.get(l.id) ?? null,
    stepsDone: counts.get(l.id) ?? 0,
    stepsTotal: SESSION_KEYS.length,
  }));
}

function lessonNotes(id: string): Record<string, string> {
  const rows = db().prepare("SELECT note_key, text FROM lesson_notes WHERE lesson_id = ?").all(id) as { note_key: string; text: string }[];
  return Object.fromEntries(rows.map((r) => [r.note_key, r.text]));
}

export function setLessonNote(id: string, key: string, text: string) {
  if (!lessonById(id)) throw new Error("Unknown lesson");
  if (!(NOTE_KEYS as readonly string[]).includes(key)) throw new Error("Unknown note");
  db()
    .prepare("INSERT INTO lesson_notes (lesson_id, note_key, text, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(lesson_id, note_key) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at")
    .run(id, key, text.slice(0, 4000), now());
}

export function lessonDetail(id: string): LessonDetail | null {
  const at = LESSONS.findIndex((l) => l.id === id);
  if (at < 0) return null;
  const summary = lessonList()[at];
  return { ...summary, book: BOOK, no: at + 1, checks: lessonChecks(id).filter((k) => ALL_KEYS.has(k)), audio: lessonAudio(id), sentences: lessonSentences(id), notes: lessonNotes(id), shadows: lessonShadows(id) };
}

export function todayPlan(at = new Date()): TodayPlan {
  const day = localDay(at);
  const startOfToday = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
  const before = (iso: string) => new Date(iso).getTime() < startOfToday;

  // lessons as of the start of today: passes and ticks from today don't change today's plan
  const passed = passedLessons();
  const ticks = db().prepare("SELECT lesson_id, check_key, at FROM lesson_checks").all() as { lesson_id: string; check_key: string; at: string }[];
  const lessons: PlanLesson[] = LESSONS.map((l) => {
    const old = new Set(ticks.filter((t) => t.lesson_id === l.id && before(t.at)).map((t) => t.check_key));
    const passedAt = passed.get(l.id);
    return {
      ...l,
      passed: !!passedAt && before(passedAt),
      completeSessions: SESSIONS.filter((s) => s.steps.every((st) => old.has(stepKey(s.no, st.id)))).map((s) => s.no),
    };
  });
  const done = new Set((db().prepare("SELECT item_key FROM day_done WHERE day = ?").all(day) as { item_key: string }[]).map((r) => r.item_key));
  const tired = !!db().prepare("SELECT 1 FROM tired_days WHERE day = ?").get(day);
  const start = startDate();
  if (!start) return unsetPlan(at, tired);
  return buildPlan({ today: at, startDate: start, lessons, tired, done });
}

/**
 * Tick an item off today's plan (or untick it). Only keys in today's plan are accepted, and only for the day
 * the page shows: a focus session that runs past midnight must not tick tomorrow's items.
 */
export function setItemDone(key: string, done: boolean, forDay?: string) {
  const plan = todayPlan();
  if (forDay && forDay !== plan.date) throw new Error("The day has changed: reload the page");
  if (!plan.items.some((i) => i.key === key)) throw new Error("Not in today's plan");
  if (done) db().prepare("INSERT OR IGNORE INTO day_done (day, item_key, at) VALUES (?, ?, ?)").run(plan.date, key, now());
  else db().prepare("DELETE FROM day_done WHERE day = ? AND item_key = ?").run(plan.date, key);
}

export function setTired(tired: boolean) {
  const day = localDay(new Date());
  if (tired) db().prepare("INSERT OR IGNORE INTO tired_days (day) VALUES (?)").run(day);
  else db().prepare("DELETE FROM tired_days WHERE day = ?").run(day);
}
