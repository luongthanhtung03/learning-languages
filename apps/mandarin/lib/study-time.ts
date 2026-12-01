import { db } from "./db";
import { localDay } from "./plan";

export const GOAL_MINUTES = 150; // 2h30 a day, Monday–Saturday (chinese-self-study-plan.md)
const MAX_BEAT = 90; // the client flushes every 30 s; anything bigger is a bug or a stale tab
const DAYS = 14;

export function addStudyTime(seconds: number) {
  const s = Math.round(Math.min(MAX_BEAT, Math.max(0, seconds)));
  if (!s) return;
  db()
    .prepare("INSERT INTO study_time (day, seconds) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET seconds = seconds + excluded.seconds")
    .run(localDay(new Date()), s);
}

export type StudyTime = {
  today: number; // seconds
  week: number; // since Monday
  goal: number; // seconds per study day
  days: { day: string; seconds: number }[]; // last 14 days, oldest first
  studyDayAverage: number | null; // average over finished Monday–Saturday days since your start date; null if none yet
};

export function getStudyTime(startDate: string | null, at = new Date()): StudyTime {
  const rows = new Map((db().prepare("SELECT day, seconds FROM study_time").all() as { day: string; seconds: number }[]).map((r) => [r.day, r.seconds]));
  const daysAgo = (n: number) => new Date(at.getFullYear(), at.getMonth(), at.getDate() - n);
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = daysAgo(DAYS - 1 - i);
    return { day: localDay(d), seconds: rows.get(localDay(d)) ?? 0, sunday: d.getDay() === 0 };
  });
  const weekStart = localDay(daysAgo((at.getDay() + 6) % 7)); // Monday
  const studyDays = startDate ? days.filter((d) => !d.sunday && d.day >= startDate && d.day < localDay(at)) : [];
  return {
    today: rows.get(localDay(at)) ?? 0,
    week: [...rows].filter(([day]) => day >= weekStart && day <= localDay(at)).reduce((s, [, v]) => s + v, 0),
    goal: GOAL_MINUTES * 60,
    days: days.map(({ day, seconds }) => ({ day, seconds })),
    studyDayAverage: studyDays.length ? studyDays.reduce((s, d) => s + d.seconds, 0) / studyDays.length : null,
  };
}
