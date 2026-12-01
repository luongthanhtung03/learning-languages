// Today's plan from chinese-self-study-plan.md: 2h30 a day, Monday–Saturday, two blocks.
// Pure (no database, no imports), so scripts/check-plan.ts can test any date. lib/plan-store.ts feeds it.

export const PHASE0_DAYS = 12; // 2 weeks of Monday–Saturday
// Months count from your start date, like the study plan's milestones ("Month 2 — introduce yourself")
const TUTOR_FROM_DAY = 28; // "from month 2: one tutor session per week"
const TWO_TUTORS_FROM_DAY = 84; // "from month 4: two per week"
export const EXIT_SESSION = 7; // after S6: the exit test

export type Block = "A" | "B";
export type ItemKind = "quiz" | "drills" | "review" | "lesson" | "lessons" | "outside";

export type PlanItem = {
  key: string; // stable within a day: "done" is stored per day + key
  block: Block;
  kind: ItemKind;
  title: string;
  detail: string;
  minutes: number;
  href: string | null; // a page in this app, or null for things done outside it (Pleco, YouTube, tutor)
  done: boolean;
};

/**
 * A lesson as of the START of today (passes and ticks from today don't count yet), so today's plan
 * stays the same all day even if you pass a lesson or finish a session this afternoon.
 */
export type PlanLesson = { id: string; title: string; passed: boolean; completeSessions: number[] };

export type TodayPlan = {
  date: string; // YYYY-MM-DD, local
  startDate: string | null; // null until you pick one: the app never guesses it
  status: "unset" | "before" | "off" | "phase0" | "phase1";
  studyDay: number | null; // 1-based count of Monday–Saturday days since the start
  phase0Day: number | null; // 1..12 in Phase 0
  lesson: (PlanLesson & { session: number }) | null; // Phase 1: current lesson and today's session: 1–6, or 7 = exit test
  tired: boolean;
  items: PlanItem[];
};

export type PlanInput = {
  today: Date;
  startDate: string;
  lessons: PlanLesson[];
  tired: boolean;
  done: Set<string>;
};

export const localDay = (dt: Date) =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

const parseDay = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** Monday–Saturday days from `from` (inclusive) to `to` (exclusive). */
function studyDaysBetween(from: Date, to: Date) {
  let n = 0;
  for (const d = new Date(from); d < to; d.setDate(d.getDate() + 1)) if (d.getDay() !== 0) n++;
  return n;
}

// Phase 0 drill group per study day (index 0..11): tones → initials → finals, then tone pairs → sandhi → mixed
const PHASE0_GROUPS = ["four-tones", "four-tones", "initials", "initials", "finals", "finals", "tone-pairs", "tone-pairs", "tone-pairs", "sandhi", "sandhi", "tone-pairs"];
const GROUP_TITLE: Record<string, string> = {
  "four-tones": "The 4 tones",
  initials: "z / zh / j",
  finals: "-n / -ng and ü",
  "tone-pairs": "20 tone pairs",
  sandhi: "Tone changes (sandhi)",
};

export const SESSION_TITLE = ["", "Blind listening + vocab", "Grammar + decode + video", "Drills", "Shadowing", "Handwriting", "Output", "Exit test"];
const SESSION_MINUTES = [0, 45, 60, 45, 40, 45, 60, 30];

export function buildPlan({ today, startDate, lessons, tired, done }: PlanInput): TodayPlan {
  const date = localDay(today);
  const day = parseDay(date);
  const start = parseDay(startDate);
  const base = { date, startDate, tired, studyDay: null, phase0Day: null, lesson: null, items: [] };

  if (day < start) return { ...base, status: "before" };
  if (day.getDay() === 0) return { ...base, status: "off" };

  const index = studyDaysBetween(start, day); // 0 = the first study day
  const items: Omit<PlanItem, "done">[] = [];
  const outsideShadow = { key: "tired-shadow", block: "A" as const, kind: "outside" as const, minutes: 10, href: null };

  if (index < PHASE0_DAYS) {
    const group = PHASE0_GROUPS[index];
    items.push(
      { key: "quiz", block: "A", kind: "quiz", title: "Ear quiz", detail: "2–3 rounds. Name the tone; replay the ones you missed.", minutes: 20, href: "/quiz" },
      { key: `drills-${group}`, block: "A", kind: "drills", title: GROUP_TITLE[group], detail: "Native line → record → compare. Rate honestly.", minutes: 35, href: `/practice/${group}` },
      { key: "review", block: "A", kind: "review", title: "Redo your “again” drills", detail: "Progress page: listen back, then redo the ones you rated again.", minutes: 20, href: "/progress" },
    );
    const lastDay = index === PHASE0_DAYS - 1;
    if (tired) items.push({ ...outsideShadow, title: "Shadow out loud", detail: "One Nhai HSK beginner video (Tiếng Trung Sơ Cấp), out loud." });
    else items.push({ key: "ear-time", block: "B", kind: "outside", title: "Ear time", detail: "Lazy Chinese or Nhai HSK beginner shadowing videos: just listen. Plus the pinyin chart and the 12 starter radicals.", minutes: lastDay ? 45 : 75, href: null });
    // booked and paid: it stays even on a tired day
    if (lastDay) items.push({ key: "tutor-check", block: "B", kind: "outside", title: "Pronunciation check with a tutor", detail: "30 min on italki: tones, zh/ch/sh, -n/-ng. Ask what you're fossilizing.", minutes: 30, href: null });
    return { ...base, status: "phase0", studyDay: index + 1, phase0Day: index + 1, items: items.map((i) => ({ ...i, done: done.has(i.key) })) };
  }

  // Phase 1: the lesson cycle. Today's session = the first one not finished; the exit test decides when you move on.
  const weekday = day.getDay(); // Monday 1 … Saturday 6
  const current = lessons.find((l) => !l.passed) ?? null;
  const session = current ? ([1, 2, 3, 4, 5, 6].find((s) => !current.completeSessions.includes(s)) ?? EXIT_SESSION) : 0;
  const daysSinceStart = Math.round((day.getTime() - start.getTime()) / 86_400_000);
  const tutorDay = (daysSinceStart >= TUTOR_FROM_DAY && weekday === 6) || (daysSinceStart >= TWO_TUTORS_FROM_DAY && weekday === 3);

  // after Sunday off, Monday's cards have piled up
  items.push({ key: "flashcards", block: "A", kind: "outside", title: "Flashcards", detail: "Pleco / Nhai HSK, audio first: say it before you flip.", minutes: weekday === 1 ? 20 : 10, href: null });
  if (current)
    items.push({
      key: `lesson-${current.id}-s${session}`,
      block: "A",
      kind: "lesson",
      title: session === EXIT_SESSION ? "Exit test" : `S${session} · ${SESSION_TITLE[session]}`,
      detail: session === EXIT_SESSION ? `${current.title}: cold, book closed. If a check fails, redo the session it names.` : current.title,
      minutes: SESSION_MINUTES[session],
      href: `/lessons/${current.id}?s=${session}`,
    });
  else items.push({ key: "no-lesson", block: "A", kind: "lessons", title: "All lessons passed", detail: "Add the next book's lessons to content/lessons.json.", minutes: 0, href: "/lessons" });

  if (tired) items.push({ ...outsideShadow, title: "Shadow out loud", detail: "An old dialogue, out loud, text hidden." });
  if (tutorDay)
    // booked and paid: it stays even on a tired day
    items.push({ key: "tutor", block: "B", kind: "outside", title: "Tutor session", detail: "italki, 30–60 min. Bring this week's S6 output: “force me to use this grammar point.”", minutes: 60, href: null });
  else if (!tired)
    items.push(
      { key: "ear-time", block: "B", kind: "outside", title: "Ear time", detail: "Nhai HSK shadowing / dictation or Lazy Chinese.", minutes: 45, href: null },
      { key: "old-lessons", block: "B", kind: "lessons", title: "Review older lessons", detail: "Re-shadow an old dialogue cold, old cards, characters from memory.", minutes: 30, href: "/lessons" },
    );

  return {
    ...base,
    status: "phase1",
    studyDay: index + 1,
    lesson: current ? { ...current, session } : null,
    items: items.map((i) => ({ ...i, done: done.has(i.key) })),
  };
}

/** No start date yet: an empty plan that asks for one. */
export function unsetPlan(today: Date, tired: boolean): TodayPlan {
  return { date: localDay(today), startDate: null, status: "unset", tired, studyDay: null, phase0Day: null, lesson: null, items: [] };
}

/** The Monday on or after `from`. */
export function nextMonday(from: Date) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
  return localDay(d);
}
