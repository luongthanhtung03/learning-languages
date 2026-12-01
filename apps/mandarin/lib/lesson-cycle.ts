// The lesson cycle (S1–S6) and the exit test, from content/lesson-cycle.json. Client-safe (no database).
import cycle from "@/content/lesson-cycle.json";

export type Step = { id: string; text: string };
export type Session = { no: number; title: string; minutes: number; note?: string; steps: Step[] };
export type ExitCheck = { id: string; text: string; fail: string; required: boolean };

export const SESSIONS: Session[] = cycle.sessions;
export const EXIT: { note: string; checks: ExitCheck[] } = cycle.exit;

/** How a tick is stored: "s1:listen-3x" for a session step, "exit:handwrite" for an exit check. */
export const stepKey = (session: number, stepId: string) => `s${session}:${stepId}`;
export const exitKey = (checkId: string) => `exit:${checkId}`;

export const ALL_KEYS = new Set([...SESSIONS.flatMap((s) => s.steps.map((st) => stepKey(s.no, st.id))), ...EXIT.checks.map((c) => exitKey(c.id))]);
export const SESSION_KEYS = SESSIONS.flatMap((s) => s.steps.map((st) => stepKey(s.no, st.id)));
export const REQUIRED_EXIT = EXIT.checks.filter((c) => c.required).map((c) => exitKey(c.id));

export type LessonStatus = "passed" | "current" | "later";
export type LessonSummary = { id: string; title: string; status: LessonStatus; passedAt: string | null; stepsDone: number; stepsTotal: number };
export type LessonAudio = { file: string; original: string; duration: number; importedAt: string };
/** The lesson audio's address. The ?v= changes on every import, so the browser never plays a cached old file. */
export const lessonAudioUrl = (lessonId: string, audio: LessonAudio) => `/api/lessons/${encodeURIComponent(lessonId)}/audio?v=${encodeURIComponent(audio.importedAt)}`;
export type Sentence = { idx: number; start: number; end: number; text: string; whisperText: string };
export const NOTE_KEYS = ["s1"] as const; // which notes a lesson can hold
/** Your latest S4 recording of a sentence, and how many you made. */
export type Shadow = { id: number; idx: number; note: string; createdAt: string; takes: number };
export type LessonDetail = LessonSummary & {
  book: string;
  no: number;
  checks: string[];
  audio: LessonAudio | null;
  sentences: Sentence[];
  notes: Record<string, string>;
  shadows: Shadow[];
};
